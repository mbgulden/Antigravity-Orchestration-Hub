import * as vscode from 'vscode';
import { StateManager } from '../../state/StateManager';
import { ContextTracker } from '../../engine/ContextTracker';
import { LineageManager } from '../../engine/LineageManager';
import { AntigravityAPI } from '../../engine/AntigravityAPI';
import { getHtmlForWebview } from './htmlTemplates';

export class DashboardWebview {
    public static currentPanel: DashboardWebview | undefined;
    private readonly _panel: vscode.WebviewPanel;
    private _stateManager: StateManager;
    private _disposables: vscode.Disposable[] = [];

    public getWebview(): vscode.Webview {
        return this._panel.webview;
    }

    private constructor(panel: vscode.WebviewPanel, stateManager: StateManager, contextTracker: ContextTracker) {
        this._panel = panel;
        this._stateManager = stateManager;
        this._update(stateManager, contextTracker);

        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
    }

    public static createOrShow(stateManager: StateManager, contextTracker: ContextTracker) {
        const column = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.viewColumn : undefined;

        if (DashboardWebview.currentPanel) {
            DashboardWebview.currentPanel._panel.reveal(column);
            DashboardWebview.currentPanel._update(stateManager, contextTracker);
            return;
        }

        const panel = vscode.window.createWebviewPanel(
            'autoContinueDashboard',
            'Agent Manager',
            column || vscode.ViewColumn.One,
            { enableScripts: true }
        );

        DashboardWebview.currentPanel = new DashboardWebview(panel, stateManager, contextTracker);

        // Handle messages from the webview
        panel.webview.onDidReceiveMessage(
            message => {
                switch (message.command) {
                    case 'clearLineage':
                        LineageManager.clearLineageHistory();
                        DashboardWebview.currentPanel?._update(stateManager, contextTracker);
                        return;
                    case 'openThread':
                        LineageManager.openThreadFile(message.id);
                        return;
                    case 'openWorkspace':
                        const uri = vscode.Uri.file(message.path);
                        vscode.commands.executeCommand('vscode.openFolder', uri, true);
                        return;
                    case 'openBrainFolder':
                        LineageManager.openBrainFolder(message.id);
                        return;
                    case 'triggerIntervention':
                        vscode.commands.executeCommand('antigravity.intervention');
                        return;
                }
            },
            null,
            DashboardWebview.currentPanel._disposables
        );
    }

    public async _update(stateManager: StateManager, contextTracker: ContextTracker) {
        const health = Math.round(contextTracker.getHealthPercentage() * 100);
        const stats = stateManager.getStats();

        // Fetch new global agent lists
        const activeSessions = LineageManager.getActiveSessions();
        const globalConversations = LineageManager.getGlobalConversations();

        // Grab new token metrics for the local session only
        const burnRate = contextTracker.getBurnRate();
        const cost = contextTracker.getEstimatedCost();
        const historyData = contextTracker.getTokenHistory();

        // Grab new API Quota metrics directly from Antigravity local language server
        let quotaHtml = '';
        let activeModelText = 'Discovering...';
        try {
            const quotas = await AntigravityAPI.getQuotaStatus();
            const activeModel = await AntigravityAPI.getCurrentModel();

            if (activeModel) activeModelText = activeModel;

            if (quotas && quotas.length > 0) {
                const quotaItemsHtml = quotas.map((q: any) => {
                    const modelName = q.modelId || 'Unknown Model';
                    const pct = Math.round((q.creditsRemaining / Math.max(q.creditsTotal, 1)) * 100);
                    const barColor = pct < 20 ? 'red' : (pct < 50 ? 'orange' : 'var(--vscode-terminal-ansiMagenta)');

                    return `
                    <div class="node-child" style="border-left: 2px solid ${barColor}; padding: 10px; background: rgba(0,0,0,0.1); border-radius: 4px;">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <p style="margin: 0;"><b>${modelName}</b></p>
                            <span style="font-size: 0.8em; opacity: 0.8;">Refreshes in ${q.refreshMinutesRemaining || 0}m</span>
                        </div>
                        <div class="bar-container" style="margin-top: 8px; height: 6px; margin-bottom: 5px; background: var(--vscode-editor-background);">
                            <div class="bar" style="width: ${pct}%; background-color: ${barColor};"></div>
                        </div>
                        <div style="text-align: right; font-size: 0.8em; color: ${barColor}; font-weight: bold; margin-top: 2px;">
                            ${q.creditsRemaining} / ${q.creditsTotal} Credits
                        </div>
                    </div>`;
                }).join('');

                quotaHtml = `<div class="card" style="border-top: 3px solid var(--vscode-terminal-ansiMagenta);">
                    <h2 style="margin-top: 0;">💎 Global Quota & Budget</h2>
                    <p style="font-size: 0.9em; opacity: 0.8; margin-bottom: 15px;">True API Budget sourced directly from ${activeModelText} Engine via Localhost Interface Hack.</p>
                    <div style="display: grid; grid-template-columns: 1fr; gap: 10px;">${quotaItemsHtml}</div></div>`;
            }
        } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }

        this._panel.title = "Agent Manager";

        const extensionUri = this._stateManager.context.extensionUri;
        const scriptUri = extensionUri
            ? this._panel.webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'dist', 'webview', 'DashboardApp.js'))
            : '';

        this._panel.webview.html = getHtmlForWebview(scriptUri, health, stats, activeSessions, globalConversations, burnRate, cost, historyData, quotaHtml);
    }

    public dispose() {
        DashboardWebview.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const x = this._disposables.pop();
            if (x) {
                x.dispose();
            }
        }
    }
}
