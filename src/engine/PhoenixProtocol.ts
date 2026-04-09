import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { CDPHandler } from './CDPHandler';

/**
 * Describes the shape of a resume intent file written by the Phoenix script
 * before triggering a VS Code window reload.
 */
interface ResumeIntent {
    /** The new extension version that was just installed */
    version: string;
    /** ISO timestamp of when the intent was written */
    timestamp: string;
    /** The prompt to inject into the active conversation after reload */
    prompt: string;
}

/** Maximum age (ms) for a resume intent to be considered fresh */
const MAX_INTENT_AGE_MS = 5 * 60 * 1000; // 5 minutes

/** Delay (ms) after activation before attempting CDP injection */
const RESUME_DELAY_MS = 15000;

/** Polling interval (ms) for the phoenix trigger file watcher */
const TRIGGER_POLL_MS = 2000;

/**
 * PhoenixProtocol manages the self-update lifecycle for the Antigravity extension.
 *
 * WHY: When the agent builds a new VSIX and reloads VS Code, the conversation
 * context is lost. This protocol enables seamless resumption by:
 * 1. Watching for a "trigger" file that signals the old extension to reload
 * 2. On re-activation, reading a "resume intent" file and injecting a
 *    continuation prompt via CDP into the active conversation
 *
 * The key insight is that VS Code preserves sidebar state (including the
 * active chat conversation) across window reloads, so the same conversation
 * will be visible after the reload — we just need to inject text into it.
 */
export class PhoenixProtocol {
    private _context: vscode.ExtensionContext;
    private _cdpHandler: CDPHandler;
    private _triggerInterval?: NodeJS.Timeout;

    constructor(context: vscode.ExtensionContext, cdpHandler: CDPHandler) {
        this._context = context;
        this._cdpHandler = cdpHandler;
    }

    /**
     * Returns the workspace `.antigravity/` directory path, or null if no workspace is open.
     */
    private getAntigravityDir(): string | null {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0) return null;
        return path.join(folders[0].uri.fsPath, '.antigravity');
    }

    /**
     * Returns the path to the resume intent JSON file.
     */
    private getIntentPath(): string | null {
        const dir = this.getAntigravityDir();
        if (!dir) return null;
        return path.join(dir, 'resume_intent.json');
    }

    /**
     * Returns the path to the phoenix trigger sentinel file.
     */
    private getTriggerPath(): string | null {
        const dir = this.getAntigravityDir();
        if (!dir) return null;
        return path.join(dir, 'phoenix_trigger');
    }

    /**
     * Starts polling for the phoenix trigger file. When detected, the extension
     * automatically reloads VS Code. This allows the phoenix.ps1 script to
     * signal a reload from outside the extension process.
     *
     * The trigger file is deleted before reloading to prevent infinite reload loops.
     */
    public startTriggerWatch(): void {
        const triggerPath = this.getTriggerPath();
        if (!triggerPath) return;

        this._triggerInterval = setInterval(() => {
            if (fs.existsSync(triggerPath)) {
                if (this._triggerInterval) clearInterval(this._triggerInterval);
                console.log('[Phoenix] Trigger file detected! Initiating window reload...');

                try {
                    fs.unlinkSync(triggerPath);
                } catch (e: unknown) {
                    const msg = e instanceof Error ? e.message : String(e);
                    console.error('[Phoenix] Failed to delete trigger file:', msg);
                }

                vscode.commands.executeCommand('workbench.action.reloadWindow');
            }
        }, TRIGGER_POLL_MS);

        this._context.subscriptions.push({ dispose: () => this.dispose() });
        console.log('[Phoenix] Trigger watcher started. Polling every 2s for phoenix_trigger file.');
    }

    /**
     * Checks for a fresh resume intent file on extension activation.
     * If found, waits for the UI to stabilize and then injects the resume
     * prompt into the active conversation via CDP.
     *
     * This is the "resurrection" step — the agent receives the prompt and
     * continues working as if no interruption occurred.
     */
    public async checkAndResume(): Promise<void> {
        const intentPath = this.getIntentPath();
        if (!intentPath || !fs.existsSync(intentPath)) return;

        try {
            const raw = fs.readFileSync(intentPath, 'utf8');
            const intent: ResumeIntent = JSON.parse(raw);

            // Validate freshness — stale intents are ignored and cleaned up
            const intentAge = Date.now() - new Date(intent.timestamp).getTime();
            if (intentAge > MAX_INTENT_AGE_MS) {
                console.log(`[Phoenix] Stale resume intent found (${Math.round(intentAge / 1000)}s old). Ignoring.`);
                fs.unlinkSync(intentPath);
                return;
            }

            console.log(`[Phoenix] Fresh resume intent found for v${intent.version}. Waiting ${RESUME_DELAY_MS / 1000}s for UI...`);
            vscode.window.showInformationMessage(
                `Phoenix Protocol: Extension updated to v${intent.version}. Resuming conversation in ${RESUME_DELAY_MS / 1000} seconds...`
            );

            // Wait for the Antigravity sidebar and CDP connections to fully stabilize
            await new Promise(resolve => setTimeout(resolve, RESUME_DELAY_MS));

            const prompt = intent.prompt || `Continue. I just updated the extension to version ${intent.version}. Please pick up exactly where we left off.`;

            if (this._cdpHandler.isConnected()) {
                await this._cdpHandler.injectPrompt(prompt);
                console.log('[Phoenix] Resume prompt injected successfully via CDP!');
                vscode.window.showInformationMessage('Phoenix Protocol: Resume prompt injected! The agent will continue momentarily.');
            } else {
                // Fallback: copy to clipboard with user notification
                await vscode.env.clipboard.writeText(prompt);
                vscode.window.showWarningMessage(
                    'Phoenix Protocol: CDP not connected after reload. Resume prompt copied to clipboard. Please paste it into the conversation.'
                );
                console.warn('[Phoenix] CDP not connected. Prompt copied to clipboard as fallback.');
            }

            // Clean up the intent file
            fs.unlinkSync(intentPath);

        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            console.error('[Phoenix] Resume failed:', msg);

            // Always clean up the intent file to prevent stale retries
            try {
                if (intentPath && fs.existsSync(intentPath)) fs.unlinkSync(intentPath);
            } catch (cleanupErr: unknown) {
                const cleanupMsg = cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr);
                console.error('[Phoenix] Cleanup failed:', cleanupMsg);
            }
        }
    }

    /**
     * Tears down the trigger file watcher interval.
     */
    public dispose(): void {
        if (this._triggerInterval) {
            clearInterval(this._triggerInterval);
            this._triggerInterval = undefined;
        }
    }
}
