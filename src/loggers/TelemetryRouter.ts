import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface TelemetryEvent {
    level: 'info' | 'warn' | 'error';
    message: string;
    timestamp?: number;
    metadata?: any;
}

export class TelemetryRouter {
    /**
     * Resolves the current isolated active workspace log directory structurally.
     */
    private static _getLogRoot(executionId: string): string | null {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) return null;

        const baseLogDir = path.join(
            workspaceFolders[0].uri.fsPath,
            '.gemini', 'antigravity', 'brain'  // Wait, Antigravity uses generic `.system_generated` per constraints
        );
        // Prompt mandates `.system_generated/logs/{executionId}/`
        const sysGeneratedBase = path.join(workspaceFolders[0].uri.fsPath, '.system_generated', 'logs');
        return path.join(sysGeneratedBase, executionId);
    }

    /**
     * Replaces scattershot global console interactions by routing distinct events 
     * straight into partitioned isolated contextual files grouped firmly by Session ID topologies.
     */
    public static routeEvent(executionId: string, event: TelemetryEvent): void {
        const ts = event.timestamp || Date.now();
        const dateStr = new Date(ts).toISOString();

        const outputStr = `[${dateStr}] [${event.level.toUpperCase()}] ${event.message}\n`;

        const logDir = this._getLogRoot(executionId);
        if (!logDir) return;

        try {
            if (!fs.existsSync(logDir)) {
                fs.mkdirSync(logDir, { recursive: true });
            }
            const logFile = path.join(logDir, 'execution_log.txt');
            fs.appendFileSync(logFile, outputStr, 'utf8');

            console.log(`[Pane: ${executionId}] ${event.message}`);
        } catch (e) {
            console.error(`[TelemetryRouter] Failed to route event natively: ${String(e)}`);
        }
    }

    /**
     * Directly breaks namespace isolations strictly for escalating critical operator faults up
     * straight into the root `overview.txt` or general global debug streams to ensure extreme 
     * visibility bounding on errors affecting generic orchestrators globally.
     */
    public static bubbleCritical(executionId: string, error: string): void {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) return;

        const globalLogFile = path.join(workspaceFolders[0].uri.fsPath, '.system_generated', 'logs', 'overview.txt');
        const dateStr = new Date().toISOString();
        const outputStr = `[${dateStr}] [CRITICAL BUBBLE] [ID: ${executionId}] ${error}\n`;

        try {
            const baseFolder = path.dirname(globalLogFile);
            if (!fs.existsSync(baseFolder)) {
                fs.mkdirSync(baseFolder, { recursive: true });
            }
            fs.appendFileSync(globalLogFile, outputStr, 'utf8');
            console.error(`[CRITICAL BUBBLE] Pane ${executionId} Escalation: ${error}`);
            
            // Also write safely to isolated log
            this.routeEvent(executionId, { level: 'error', message: `CRITICAL BUBBLE: ${error}` });
        } catch (e) {
            console.error(`[TelemetryRouter] Failed to map critical bubble. Trace: ${String(e)}`);
        }
    }
}
