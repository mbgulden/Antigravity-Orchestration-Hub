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
    /** Optional conversation name to resume */
    targetConversation?: string;
}

/** Maximum age (ms) for a resume intent to be considered fresh */
const MAX_INTENT_AGE_MS = 5 * 60 * 1000; // 5 minutes

/** Polling loop interval to check if the exact UI target is mounted */
const UI_POLL_INTERVAL_MS = 5000;

/** Maximum UI polling retries before aborting the injection (36 * 5s = 3 minutes) */
const MAX_UI_POLL_RETRIES = 36;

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

            console.log(`[Phoenix] Fresh resume intent found for v${intent.version}. Initiating asynchronous UI polling...`);
            vscode.window.showInformationMessage(`Phoenix Protocol Active: Waiting for UI to stabilize before resuming conversation...`);

            // Dynamically poll for the UI target instead of a blind timeout
            let uiReady = false;
            let attempts = 0;

            while (attempts < MAX_UI_POLL_RETRIES && !uiReady) {
                attempts++;
                uiReady = await this._cdpHandler.isUITargetReady();
                
                if (!uiReady) {
                    console.log(`[Phoenix] UI not ready (Attempt ${attempts}/${MAX_UI_POLL_RETRIES}). Waiting ${UI_POLL_INTERVAL_MS}ms...`);
                    await new Promise(resolve => setTimeout(resolve, UI_POLL_INTERVAL_MS));
                }
            }

            const prompt = intent.prompt || `Continue. I just updated the extension to version ${intent.version}. Please pick up exactly where we left off.`;

            if (uiReady) {
                // If a target conversation was specified, use Native Backdoor DOM execution to switch to it first.
                if (intent.targetConversation) {
                    console.log(`[Phoenix] Target conversation specified: ${intent.targetConversation}. Automating QuickPick navigation...`);
                    const domPayload = `
                        (function() {
                            try {
                                const histBtn = document.querySelector('[title="Past Conversations"]') || document.querySelector('[aria-label="Past Conversations"]');
                                if (histBtn) {
                                    histBtn.click();
                                    setTimeout(() => {
                                        const input = document.querySelector('.quick-input-filter .monaco-inputbox input');
                                        if (input) {
                                            input.value = "${intent.targetConversation}";
                                            input.dispatchEvent(new Event('input', { bubbles: true }));
                                            setTimeout(() => {
                                                // First Enter: Confirm conversation selection
                                                const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true });
                                                input.dispatchEvent(enterEvent);
                                                
                                                // Second Enter: Confirm 'Open in same window' default option
                                                setTimeout(() => {
                                                    const secondEnter = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true });
                                                    if (document.activeElement) {
                                                        document.activeElement.dispatchEvent(secondEnter);
                                                    } else {
                                                        document.dispatchEvent(secondEnter);
                                                    }
                                                }, 800);
                                            }, 800);
                                        }
                                    }, 500);
                                }
                            } catch (e) {
                                console.error('[Phoenix DOM Target] Error:', e);
                            }
                        })();
                    `;
                    await this._cdpHandler.executeGlobalScript(domPayload);
                    // Wait an additional 2 seconds for the conversation to fully hydrate and mount
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }

                const success = await this._cdpHandler.injectPrompt(prompt);
                if (success) {
                    console.log('[Phoenix] Resume prompt injected successfully via CDP!');
                    vscode.window.showInformationMessage('Phoenix Protocol: Resume prompt injected! The agent will continue momentarily.');
                } else {
                    await this._fallbackToClipboard(prompt, 'Injection returned false despite UI being ready.');
                }
            } else {
                await this._fallbackToClipboard(prompt, `Timeout after ${MAX_UI_POLL_RETRIES} attempts. Target never became ready.`);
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

    private async _fallbackToClipboard(prompt: string, reason: string): Promise<void> {
        await vscode.env.clipboard.writeText(prompt);
        vscode.window.showWarningMessage(
            'Phoenix Protocol: CDP Injection failed. Resume prompt copied to clipboard. Please paste it into the conversation manually.'
        );
        console.warn(`[Phoenix] Fallback to clipboard. Reason: ${reason}`);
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
