import * as vscode from 'vscode';
import * as http from 'http';

/**
 * Interface representing the structure of tracked statistics.
 */
export interface AutoContinueStats {
    files: number;
    commands: number;
    recoveries: number;
    handoffs: number;
    lastResetDate: number;

    // Budget Tracking Properties
    budgetCumulativeTokens: number;
    budgetWindowStart: number;
}

/**
 * StateManager handles the persistence of extension state and statistics.
 * It strictly proxies requests into the Antigravity local Python Supervisor Daemon
 * running on http://127.0.0.1:5001.
 */
export class StateManager {
    private _isActive: boolean = false;
    private readonly _context: vscode.ExtensionContext;

    public get context(): vscode.ExtensionContext {
        return this._context;
    }
    private readonly STATE_KEY = 'autoContinue.isActive';

    private _onDidChangeStats = new vscode.EventEmitter<AutoContinueStats>();
    public readonly onDidChangeStats = this._onDidChangeStats.event;

    // New telemetry event for the UI
    private _telemetry: any[] = [];
    private _onDidChangeTelemetry = new vscode.EventEmitter<any[]>();
    public readonly onDidChangeTelemetry = this._onDidChangeTelemetry.event;

    // Optimistic cache for synchronous downstream consumers
    private _statsCache: AutoContinueStats = {
        files: 0, commands: 0, recoveries: 0, handoffs: 0, lastResetDate: Date.now(),
        budgetCumulativeTokens: 0, budgetWindowStart: Date.now()
    };

    constructor(context: vscode.ExtensionContext) {
        this._context = context;
        this._isActive = this._context.globalState.get<boolean>(this.STATE_KEY, false);
        this.syncWithDaemon();
    }

    /**
     * Executes a native node http request to prevent cross-platform fetch API issues.
     */
    private _doProxyFetch(path: string, method: string = 'GET', data?: any): Promise<any> {
        return new Promise((resolve, reject) => {
            const req = http.request(`http://127.0.0.1:5001${path}`, {
                method,
                headers: data ? { 'Content-Type': 'application/json' } : {}
            }, res => {
                let body = '';
                res.on('data', chunk => body += chunk);
                res.on('end', () => {
                    if (res.statusCode === 200 || res.statusCode === 201) {
                        try { resolve(JSON.parse(body)); } catch(e) { resolve(body); }
                    } else {
                        reject(new Error(`Daemon sync failed: HTTP ${res.statusCode}`));
                    }
                });
            });
            req.on('error', reject);
            if (data) req.write(JSON.stringify(data));
            req.end();
        });
    }

    /**
     * Toggles the active state of the auto-continue agent
     */
    public toggleActive(): void {
        this._isActive = !this._isActive;
        this._context.globalState.update(this.STATE_KEY, this._isActive);

        if (this._isActive) {
            vscode.window.showInformationMessage('Auto-Continue: ENABLED');
        } else {
            vscode.window.showInformationMessage('Auto-Continue: PAUSED');
        }
    }

    /**
     * Checks if the extension is currently active
     */
    public get isActive(): boolean {
        return this._isActive;
    }

    public updateTelemetry(telemetry: any[]): void {
        this._telemetry = telemetry;
        this._onDidChangeTelemetry.fire(this._telemetry);
    }

    public getTelemetry(): any[] {
        return this._telemetry;
    }

    /**
     * Pulls the exact SQL row from the daemon
     */
    public async syncWithDaemon(): Promise<void> {
        try {
            const payload = await this._doProxyFetch('/api/stats');
            if (payload && payload.hasOwnProperty("files")) {
                this._statsCache = payload as AutoContinueStats;
                this._onDidChangeStats.fire(this._statsCache);
            }
        } catch (e) {
            console.error('[Auto-Continue] Failed to sync with Sovereign Daemon SQLite API.', e);
        }
    }

    /**
     * Increments the count for a specific stat category
     * @param {'files' | 'commands' | 'recoveries' | 'handoffs'} category
     */
    public incrementStat(category: 'files' | 'commands' | 'recoveries' | 'handoffs'): void {
        // Reset weekly ROI if more than 7 days passed natively
        const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
        if (Date.now() - this._statsCache.lastResetDate > SEVEN_DAYS_MS) {
            this._statsCache.files = 0;
            this._statsCache.commands = 0;
            this._statsCache.recoveries = 0;
            this._statsCache.handoffs = 0;
            this._statsCache.lastResetDate = Date.now();
        }

        // Optimistic update
        this._statsCache[category] += 1;
        this._onDidChangeStats.fire(this._statsCache);

        // Async dispatch
        this._doProxyFetch('/api/stats/increment', 'POST', { category }).catch(err => {
            console.error('[Auto-Continue] SQLite proxy increment failed', err);
        });
    }

    /**
     * Directly updates the cumulative token budget and manages the window reset logic.
     * This is called continuously by ContextTracker.
     */
    public updateBudgetTokens(addedTokens: number, refreshWindowHours: number): void {
        const REFRESH_MS = refreshWindowHours * 60 * 60 * 1000;
        const now = Date.now();

        // Optimistic update
        if (now - this._statsCache.budgetWindowStart > REFRESH_MS) {
            this._statsCache.budgetCumulativeTokens = 0;
            this._statsCache.budgetWindowStart = now;
        }
        this._statsCache.budgetCumulativeTokens += addedTokens;
        this._onDidChangeStats.fire(this._statsCache);

        // Async dispatch
        this._doProxyFetch('/api/stats/budget', 'POST', { addedTokens, refreshWindowHours })
            .then(() => this.syncWithDaemon()) // Pull real SQL truth
            .catch(err => {
                console.error('[Auto-Continue] SQLite proxy budget tracking failed', err);
            });
    }

    /**
     * Retrieves the optimistic tracking stats synchronously for core systems
     * @returns {AutoContinueStats} The stats object
     */
    public getStats(): AutoContinueStats {
        return this._statsCache;
    }

    public dispose() {
        this._onDidChangeStats.dispose();
        this._onDidChangeTelemetry.dispose();
    }
}
