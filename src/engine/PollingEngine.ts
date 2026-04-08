import * as vscode from 'vscode';
import { StateManager } from '../state/StateManager';
import { CDPHandler } from './CDPHandler';

/** Interval between CDP reconnection attempts when disconnected (30s) */
const CDP_RECONNECT_INTERVAL_MS = 30000;

/**
 * PollingEngine drives the core auto-accept loop.
 *
 * On every tick it:
 * 1. Checks context health (overload / handoff)
 * 2. Dynamically throttles based on usage API
 * 3. Pings telemetry to the supervisor daemon
 * 4. Dispatches queued megaprompts from the React Dashboard
 * 5. Executes CDP injection script for DOM-based auto-accept
 * 6. Falls back to VS Code native command-based accept handlers
 * 7. Monitors CDP connection health and triggers reconnection
 */
export class PollingEngine {
    private _stateManager: StateManager;
    private _intervalId: NodeJS.Timeout | null = null;
    private _cdpHandler: CDPHandler;
    private _context: vscode.ExtensionContext;

    private _currentInterval: number = 2000;
    private _lastTelemetryPing: number = 0;
    private _lastCDPReconnectAttempt: number = 0;

    private _fileAcceptHandler: () => Promise<void>;
    private _terminalAcceptHandler: () => Promise<void>;
    private _contextHealthCheck?: () => Promise<void>;

    constructor(
        context: vscode.ExtensionContext,
        stateManager: StateManager,
        fileHandler: () => Promise<void>,
        terminalHandler: () => Promise<void>,
        cdpHandler: CDPHandler
    ) {
        this._context = context;
        this._stateManager = stateManager;
        this._fileAcceptHandler = fileHandler;
        this._terminalAcceptHandler = terminalHandler;
        this._cdpHandler = cdpHandler;

        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('autoContinue.pollingSpeed')) {
                this.updateIntervalSpeed();
            }
        });

        this.updateIntervalSpeed();
    }

    /**
     * Inject an optional context health check that runs every interval.
     */
    public setContextHealthCheck(checker: () => Promise<void>) {
        this._contextHealthCheck = checker;
    }

    /**
     * Updates polling speed from settings and API limits.
     */
    private async updateIntervalSpeed() {
        const config = vscode.workspace.getConfiguration('autoContinue');
        let baseInterval = config.get<number>('pollingSpeed', 2000);

        try {
            const isDev = this._context.extensionMode === vscode.ExtensionMode.Development;
            const pythonPort = isDev ? 5002 : 5001;
            const response = await fetch(`http://localhost:${pythonPort}/api/usage`);
            if (response.ok) {
                const data = await response.json();
                const activeModel = data.active_model;
                const activeUsage = data.models?.[activeModel];
                if (activeUsage) {
                    if (activeUsage.status === 'warning') {
                        baseInterval *= 2;
                    } else if (activeUsage.status === 'critical') {
                        baseInterval *= 5;
                    }
                }
            }
        } catch (e) {
            // Supervisor daemon likely down, keep base interval
        }

        this._currentInterval = baseInterval;

        if (this._intervalId) {
            this.stop();
            if (this._stateManager.isActive) {
                this.start();
            }
        }
    }

    /** Starts the polling loop */
    public start() {
        if (this._intervalId) {
            return;
        }

        console.log(`[Auto-Continue] Starting polling engine at ${this._currentInterval}ms`);

        // Start CDP session for Dashboard Headless Dispatch
        this._cdpHandler.start(this._context).catch(e => console.error("[Auto-Continue CDP] Start failed:", e));

        this._intervalId = setInterval(async () => {
            if (!this._stateManager.isActive) {
                this.stop();
                return;
            }

            await this.runLoop();

        }, this._currentInterval);
    }

    /** Stops the polling loop */
    public stop() {
        if (this._intervalId) {
            clearInterval(this._intervalId);
            this._intervalId = null;
            console.log(`[Auto-Continue] Polling engine stopped.`);
            this._cdpHandler.stop().catch(e => console.error("[Auto-Continue CDP] Stop failed:", e));
        }
    }

    /**
     * The actual polling logic executed every interval.
     */
    private async runLoop() {
        try {
            // 0. Supervisor: Check if context handoff needs to happen
            if (this._contextHealthCheck) {
                await this._contextHealthCheck();
            }

            // Periodically check throttle status
            if (Math.random() < 0.1) {
                await this.updateIntervalSpeed();
            }

            // Secure Node.js Telemetry Ping (every ~30s)
            const now = Date.now();
            if (now - this._lastTelemetryPing > 30000) {
                this._lastTelemetryPing = now;
                try {
                    const isDev = this._context.extensionMode === vscode.ExtensionMode.Development;
                    const pythonPort = isDev ? 5002 : 5001;
                    fetch(`http://localhost:${pythonPort}/api/telemetry`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ msg: 'CDP Polling Engine Active', level: 'info' })
                    }).catch(() => { /* silent fail if supervisor down */ });
                } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
            }

            // 0.5 Check the React Dashboard Megaprompt Dispatch Queue
            await this._checkDashboardQueues();

            // --- CDP Resilience: Reconnect if disconnected ---
            if (!this._cdpHandler.isConnected()) {
                const failures = this._cdpHandler.getConsecutiveFailures();
                const backoff = Math.min(CDP_RECONNECT_INTERVAL_MS * Math.pow(2, Math.min(failures, 4)), 300000);
                
                if (now - this._lastCDPReconnectAttempt > backoff) {
                    this._lastCDPReconnectAttempt = now;
                    console.log(`[Auto-Continue CDP] Not connected (${failures} consecutive failures). Reconnecting...`);
                    await this._cdpHandler.reconnect(this._context);
                }
            }

            // Automation Execution Loops (File & Terminal Acceptance) have been removed
            // Native supersmooth disk patcher handles these natively in the DOM process.

        } catch (e) {
            console.error(`[Auto-Continue] Error in polling loop:`, e);
        }
    }

    /**
     * Checks the supervisor daemon for queued megaprompts and allow-list sync requests.
     */
    private async _checkDashboardQueues(): Promise<void> {
        try {
            const isDev = this._context.extensionMode === vscode.ExtensionMode.Development;
            const pythonPort = isDev ? 5002 : 5001;
            const queueRes = await fetch(`http://localhost:${pythonPort}/api/dispatch/queue`);
            if (queueRes.ok) {
                const queueData = await queueRes.json();
                if (queueData && queueData.prompt) {
                    try {
                        vscode.commands.executeCommand('auto-continue.swarm.dispatchHeadless', queueData.prompt, !!queueData.use_jules);
                    } catch (e) {
                        console.error("Failed to execute headless payload", e);
                    }
                }
            }

            // Check for incoming Unrestricted Allow List Sync requests
            const settingsRes = await fetch(`http://localhost:${pythonPort}/api/settings/allow_list/queue`);
            if (settingsRes.ok) {
                const settingsData = await settingsRes.json();
                if (settingsData && settingsData.payload) {
                    try {
                        vscode.commands.executeCommand('auto-continue.syncAllowListNative', settingsData.payload);
                    } catch (e) {
                        console.error("Failed to execute settings sync payload", e);
                    }
                }
            }
        } catch (e) { /* ignore disconnected daemon */ }
    }
}
