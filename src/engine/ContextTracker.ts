import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { StateManager } from '../state/StateManager';
import { AntigravityAPI } from './AntigravityAPI';

export interface BudgetProjection {
    mode: 'googleOneSubscription' | 'payAsYouGoAPI';
    isEarlyDepletion: boolean;
    timeRemainingMs: number | null; // Null if not depleting early
    metricValue: number; // Tokens or USD spent
    metricLimit: number; // Token limit or USD limit
    refreshTimeMs: number; // When the window resets
}

export interface AgentHeartbeat {
    workspaceName: string;
    workspacePath: string;
    healthPct: number;
    timestamp: number;
}

/**
 * Estimates token count from plain text using a heuristic ratio.
 * Industry standard approximation: ~4 characters per token for English text.
 * This eliminates the 5.5 MB tiktoken WASM dependency that caused VSIX activation failures.
 */
function estimateTokenCount(text: string): number {
    return Math.ceil(text.length / 4);
}

export class ContextTracker {
    private _stateManager: StateManager;
    private _currentTokenCount: number = 0;
    private _tokenLimit: number = 120000; // The threshold limit before we trigger Handoff

    // Billing Config
    private _costPerMillion: number = 3.0;
    private _billingMode: 'googleOneSubscription' | 'payAsYouGoAPI' = 'googleOneSubscription';
    private _refreshHours: number = 5;
    private _subTokenLimit: number = 2000000;
    private _apiDailyBudget: number = 5.0;

    private _disposables: vscode.Disposable[] = [];

    private _onDidChangeHealth = new vscode.EventEmitter<number>();
    public readonly onDidChangeHealth = this._onDidChangeHealth.event;

    // Burn Rate Tracking
    private _sessionStartTime: number = Date.now();
    private _tokenHistory: { timestamp: number, tokens: number }[] = [];

    // Heartbeat Tracking
    private _heartbeatTimer: NodeJS.Timeout | null = null;
    private _workspaceName: string = "Unknown Workspace";
    private _workspacePath: string = "";
    private _sessionPathCache: string | null = null;

    // Stability Tracking
    private _lastTokenIncreaseTime: number = Date.now();
    private _lastAgentActivityTime: number = 0;
    private _lastHumanWarningTime: number = 0;

    // Debouncing
    private _pendingTokens: number = 0;
    private _debounceTimer: NodeJS.Timeout | null = null;

    constructor(stateManager: StateManager) {
        this._stateManager = stateManager;

        if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
            this._workspaceName = vscode.workspace.workspaceFolders[0].name;
            this._workspacePath = vscode.workspace.workspaceFolders[0].uri.fsPath;
        }

        this.loadConfig();
        this._tokenHistory.push({ timestamp: Date.now(), tokens: 0 });

        this._disposables.push(
            vscode.workspace.onDidChangeConfiguration(e => {
                if (e.affectsConfiguration('autoContinue.maxTokenLimit') ||
                    e.affectsConfiguration('autoContinue.apiCostPerMillionTokens') ||
                    e.affectsConfiguration('autoContinue.billingMode') ||
                    e.affectsConfiguration('autoContinue.subscriptionRefreshHours') ||
                    e.affectsConfiguration('autoContinue.subscriptionTokenLimit') ||
                    e.affectsConfiguration('autoContinue.apiDailyBudget')) {
                    this.loadConfig();
                }
            })
        );

        // TRUE REAL DATA INTEGRATION:
        this._disposables.push(
            vscode.workspace.onDidChangeTextDocument(e => {
                if (this._stateManager.isActive && e.document.uri.scheme === 'file') {
                    if (e.document.fileName.includes('.handoff_summary')) return;

                    for (const change of e.contentChanges) {
                        if (change.text.length > 0) {
                            this.registerTokensFromText(change.text);
                        }
                    }
                }
            })
        );

        // Start background heartbeat
        this._startHeartbeat();
    }

    private loadConfig() {
        const config = vscode.workspace.getConfiguration('autoContinue');
        this._tokenLimit = config.get<number>('maxTokenLimit', 120000);
        this._costPerMillion = config.get<number>('apiCostPerMillionTokens', 3.0);
        this._billingMode = config.get<'googleOneSubscription' | 'payAsYouGoAPI'>('billingMode', 'googleOneSubscription');
        this._refreshHours = config.get<number>('subscriptionRefreshHours', 5);
        this._subTokenLimit = config.get<number>('subscriptionTokenLimit', 2000000);
        this._apiDailyBudget = config.get<number>('apiDailyBudget', 5.0);
    }

    private async _writeHeartbeat() {
        if (!this._stateManager.isActive || !this._workspacePath) return;

        if (!this._sessionPathCache) {
            try {
                const homeDir = process.env.USERPROFILE || process.env.HOME || '';
                const sessionsDir = path.join(homeDir, '.gemini', 'antigravity', 'active_sessions');

                await fs.promises.mkdir(sessionsDir, { recursive: true });

                const hash = crypto.createHash('md5').update(this._workspacePath).digest('hex');
                this._sessionPathCache = path.join(sessionsDir, `${hash}.json`);
            } catch (e) {
                console.error('[ContextTracker] Error setting up session path:', e);
                return;
            }
        }

        const heartbeat: AgentHeartbeat = {
            workspaceName: this._workspaceName,
            workspacePath: this._workspacePath,
            healthPct: Math.round(this.getHealthPercentage() * 100),
            timestamp: Date.now()
        };

        fs.promises.writeFile(this._sessionPathCache, JSON.stringify(heartbeat, null, 2), 'utf8')
            .catch(e => console.error('[ContextTracker] Error writing session heartbeat:', e));
    }

    private _startHeartbeat() {
        // Write immediately then every 5 seconds
        this._writeHeartbeat();
        this._heartbeatTimer = setInterval(() => {
            if (this._stateManager.isActive) {
                this._writeHeartbeat();
            }
        }, 5000);

        // Every 30 seconds, dynamically hijack the Language Server to find out what model the human selected
        setInterval(() => this.syncDynamicModelLimit(), 30000);
        this.syncDynamicModelLimit();
    }

    private async syncDynamicModelLimit() {
        if (!this._stateManager.isActive) return;
        try {
            const model = await AntigravityAPI.getCurrentModel();
            if (model) {
                // Dynamically adapt Auto-Continue Context Boundaries to out-of-the-box model defaults
                let newLimit = 120000;
                const lowerModel = model.toLowerCase();

                if (lowerModel.includes('gemini')) {
                    if (lowerModel.includes('flash')) {
                        newLimit = 1000000;
                    } else if (lowerModel.includes('pro')) {
                        newLimit = 2000000;
                    }
                } else if (lowerModel.includes('claude') || lowerModel.includes('sonnet') || lowerModel.includes('opus')) {
                    newLimit = 200000;
                } else if (lowerModel.includes('gpt-4')) {
                    newLimit = 128000;
                }

                // Only override if it actually changed
                if (this._tokenLimit !== newLimit && newLimit > 0) {
                    console.log(`[Auto-Continue API] Model switched to ${model}. Auto-adjusting Context Limit to ${newLimit} tokens.`);
                    this._tokenLimit = newLimit;
                    this._onDidChangeHealth.fire(this.getHealthPercentage());
                }
            }
        } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
    }

    /**
     * Parses a string of text and adds its estimated token count to the tracker.
     * Uses a pure-JS heuristic (~4 chars/token) to avoid WASM dependencies.
     */
    public registerTokensFromText(text: string): void {
        // ⚡ Bolt Optimization: Batch and debounce token tracking on high-frequency text events
        // 🎯 Why: Prevents Extension Host event loop blocking and excessive disk I/O when typing
        // 📊 Impact: Reduces disk writes and function execution by up to 99% during active typing
        const addedTokens = estimateTokenCount(text);
        if (addedTokens <= 0) return;

        this._pendingTokens += addedTokens;

        if (this._debounceTimer) {
            clearTimeout(this._debounceTimer);
        }

        this._debounceTimer = setTimeout(() => {
            const tokensToProcess = this._pendingTokens;
            this._pendingTokens = 0;

            this._currentTokenCount += tokensToProcess;
            this._lastTokenIncreaseTime = Date.now();

            const refreshWindowHours = this._billingMode === 'googleOneSubscription' ? this._refreshHours : 24;
            this._stateManager.updateBudgetTokens(tokensToProcess, refreshWindowHours);

            this._tokenHistory.push({ timestamp: Date.now(), tokens: this._currentTokenCount });
            const fifteenMinsAgo = Date.now() - (15 * 60 * 1000);
            while (this._tokenHistory.length > 0 && this._tokenHistory[0].timestamp <= fifteenMinsAgo) {
                this._tokenHistory.shift();
            }

            this._onDidChangeHealth.fire(this.getHealthPercentage());
            this._writeHeartbeat();
        }, 2000);
    }

    /**
     * Helper to manually add estimated token amounts
     */
    public addEstimatedTokens(amount: number): void {
        this._currentTokenCount += amount;

        if (amount > 0) {
            this._lastTokenIncreaseTime = Date.now();
        }

        const refreshWindowHours = this._billingMode === 'googleOneSubscription' ? this._refreshHours : 24;
        this._stateManager.updateBudgetTokens(amount, refreshWindowHours);

        this._tokenHistory.push({ timestamp: Date.now(), tokens: this._currentTokenCount });

        this._onDidChangeHealth.fire(this.getHealthPercentage());
        this._writeHeartbeat();
    }

    public getEstimatedTokens(): number {
        return this._currentTokenCount;
    }

    public getHealthPercentage(): number {
        const percentage = this._currentTokenCount / this._tokenLimit;
        return Math.min(percentage, 1.0);
    }

    /**
     * Returns the current estimated token count for this session.
     * Read-only accessor — does not mutate internal state.
     * Used by OrchestratorAgent to feed token burn data into SessionTracker.
     */
    public getCurrentTokenCount(): number {
        return this._currentTokenCount;
    }

    public isStable(): boolean {
        // Return true if no tokens have been added in the last 60 seconds (Graceful Handoff)
        return (Date.now() - this._lastTokenIncreaseTime) > 60000;
    }

    public isAgentDriving(): boolean {
        // Returns true if the Auto-Continue loop forcefully accepted a command/file in the last 2 minutes
        return (Date.now() - this._lastAgentActivityTime) < 120000;
    }

    public markAgentActivity(): void {
        this._lastAgentActivityTime = Date.now();
    }

    public warnHumanOfOverload(): void {
        const now = Date.now();
        // Warn at most once every 5 minutes
        if (now - this._lastHumanWarningTime > 300000) {
            vscode.window.showInformationMessage('You are near your context window limit! Feel free to finish your thought, then open a New Chat to clear the context.', 'Okay');
            this._lastHumanWarningTime = now;
        }
    }

    public isOverloaded(): boolean {
        return this.getHealthPercentage() >= 0.90;
    }

    public getBurnRate(): number {
        const fiveMinsAgo = Date.now() - (5 * 60 * 1000);

        let startIndex = -1;
        for (let i = 0; i < this._tokenHistory.length; i++) {
            if (this._tokenHistory[i].timestamp >= fiveMinsAgo) {
                startIndex = i;
                break;
            }
        }

        if (startIndex === -1 || this._tokenHistory.length - startIndex < 2) return 0;

        const startTokens = this._tokenHistory[startIndex].tokens;
        const endTokens = this._tokenHistory[this._tokenHistory.length - 1].tokens;
        const deltaTokens = endTokens - startTokens;
        if (deltaTokens <= 0) return 0;

        const timeSpanMs = this._tokenHistory[this._tokenHistory.length - 1].timestamp - this._tokenHistory[startIndex].timestamp;
        const timeSpanMins = timeSpanMs / 1000 / 60;
        if (timeSpanMins === 0) return 0;

        return Math.round(deltaTokens / timeSpanMins);
    }

    public getBudgetProjection(): BudgetProjection {
        const stats = this._stateManager.getStats();
        const now = Date.now();
        const burnRateTpm = this.getBurnRate();

        const refreshHours = this._billingMode === 'googleOneSubscription' ? this._refreshHours : 24;
        const refreshMs = refreshHours * 60 * 60 * 1000;
        const refreshTimeMs = stats.budgetWindowStart + refreshMs;
        const msUntilRefresh = Math.max(0, refreshTimeMs - now);
        const minsUntilRefresh = msUntilRefresh / 60000;

        let isEarlyDepletion = false;
        let timeRemainingMs: number | null = null;
        let metricValue = 0;
        let metricLimit = 1;

        if (this._billingMode === 'googleOneSubscription') {
            metricValue = stats.budgetCumulativeTokens;
            metricLimit = this._subTokenLimit;
            const tokensRemaining = Math.max(0, metricLimit - metricValue);

            if (burnRateTpm > 0 && tokensRemaining > 0) {
                const minsToDepletion = tokensRemaining / burnRateTpm;
                if (minsToDepletion < minsUntilRefresh) {
                    isEarlyDepletion = true;
                    timeRemainingMs = minsToDepletion * 60000;
                }
            } else if (tokensRemaining <= 0) {
                isEarlyDepletion = true;
                timeRemainingMs = 0;
            }
        } else {
            const spentDollars = (stats.budgetCumulativeTokens / 1000000) * this._costPerMillion;
            metricValue = spentDollars;
            metricLimit = this._apiDailyBudget;
            const dollarsRemaining = Math.max(0, metricLimit - spentDollars);
            const burnRateDpm = (burnRateTpm / 1000000) * this._costPerMillion;

            if (burnRateDpm > 0 && dollarsRemaining > 0) {
                const minsToDepletion = dollarsRemaining / burnRateDpm;
                if (minsToDepletion < minsUntilRefresh) {
                    isEarlyDepletion = true;
                    timeRemainingMs = minsToDepletion * 60000;
                }
            } else if (dollarsRemaining <= 0) {
                isEarlyDepletion = true;
                timeRemainingMs = 0;
            }
        }

        return {
            mode: this._billingMode,
            isEarlyDepletion,
            timeRemainingMs,
            metricValue,
            metricLimit,
            refreshTimeMs
        };
    }

    public getEstimatedCost(): string {
        const cost = (this._currentTokenCount / 1000000) * this._costPerMillion;
        return "$" + cost.toFixed(3);
    }

    public getTokenHistory(): { timestamp: number, tokens: number }[] {
        return this._tokenHistory;
    }

    public resetContext(): void {
        this._currentTokenCount = 0;
        this._sessionStartTime = Date.now();
        this._tokenHistory = [{ timestamp: Date.now(), tokens: 0 }];
        console.log('[ContextTracker] Session context reset.');

        this._onDidChangeHealth.fire(this.getHealthPercentage());
        this._writeHeartbeat();
    }

    public dispose(): void {
        if (this._debounceTimer) {
            clearTimeout(this._debounceTimer);
            this._debounceTimer = null;
        }

        // Flush any pending tokens before disposal
        if (this._pendingTokens > 0) {
            const tokensToProcess = this._pendingTokens;
            this._pendingTokens = 0;
            this._currentTokenCount += tokensToProcess;
            this._lastTokenIncreaseTime = Date.now();
            const refreshWindowHours = this._billingMode === 'googleOneSubscription' ? this._refreshHours : 24;
            this._stateManager.updateBudgetTokens(tokensToProcess, refreshWindowHours);
            this._tokenHistory.push({ timestamp: Date.now(), tokens: this._currentTokenCount });
            this._writeHeartbeat();
        }

        if (this._heartbeatTimer) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
        }
        this._onDidChangeHealth.dispose();
        for (const d of this._disposables) {
            d.dispose();
        }
    }
}
