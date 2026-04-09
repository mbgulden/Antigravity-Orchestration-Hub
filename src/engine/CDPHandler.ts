import * as vscode from 'vscode';
import WebSocket = require('ws');

export interface CDPTrafficEvent {
    type: 'click' | 'block' | 'reload' | 'heartbeat_fail';
    message: string;
}

/**
 * BackdoorHandler (named CDPHandler for backward compatibility)
 * Manages local WebSocket Server to transmit raw JavaScript payloads
 * directly into the Antigravity IDE renderer, bypassing all external CDP port scanners.
 */
export class CDPHandler {
    private _wss: WebSocket.Server | null = null;
    private _connections = new Set<WebSocket>();
    private _isEnabled = false;
    private _consecutiveFailures = 0;

    constructor() {}

    public isConnected(): boolean {
        return this._connections.size > 0;
    }

    public getConsecutiveFailures(): number {
        return this._consecutiveFailures;
    }

    public async checkCDPStatus(): Promise<{active: boolean, multipleWindows: boolean}> {
        // Backwards compatibility for callers, active if we have connected IDE windows
        return { active: this.isConnected(), multipleWindows: this._connections.size > 1 };
    }

    public async isCDPAvailable(): Promise<boolean> {
        return this.isConnected();
    }

    public async start(context: vscode.ExtensionContext): Promise<void> {
        this._isEnabled = true;
        this._startServer();
    }

    public async reconnect(context: vscode.ExtensionContext): Promise<void> {
        if (!this._isEnabled) return;
        console.log('[Native Backdoor] Reconnecting Polling Engine... verifying server');
        if (!this._wss) {
            this._startServer();
        }
    }

    public async stop(): Promise<void> {
        this._isEnabled = false;
        if (this._wss) {
            this._wss.close();
            this._wss = null;
        }
        for (const ws of this._connections) {
            ws.close();
        }
        this._connections.clear();
    }

    private _startServer() {
        if (this._wss) return;
        
        try {
            this._wss = new WebSocket.Server({ port: 5005, path: '/backdoor' });
            
            this._wss.on('connection', (ws: WebSocket) => {
                console.log('[Native Backdoor] IDE Renderer connected successfully.');
                this._connections.add(ws);
                this._consecutiveFailures = 0;
                
                ws.on('message', (message: WebSocket.Data) => {
                    const msgStr = message.toString();
                    if (msgStr === 'RELOAD_WINDOW') {
                        console.log('[Native Backdoor] Received RELOAD_WINDOW event from external client. Executing natively...');
                        vscode.commands.executeCommand('workbench.action.reloadWindow');
                    }
                });
                
                ws.on('close', () => {
                    console.log('[Native Backdoor] IDE Renderer disconnected.');
                    this._connections.delete(ws);
                    if (this._connections.size === 0) {
                        this._consecutiveFailures++;
                    }
                });
                
                ws.on('error', (err) => {
                    console.log(`[Native Backdoor] Client error: ${err.message}`);
                });
            });
            
            this._wss.on('error', (err: any) => {
                // Ignore address in use if another extension host context claimed it
                if (err.code === 'EADDRINUSE') {
                    console.warn('[Native Backdoor] WS Port 5005 is already bound by another container process.');
                }
            });
            console.log('[Native Backdoor] WebSocket Command Server initialized on ws://127.0.0.1:5005/backdoor');
        } catch (e) {
            console.error('[Native Backdoor] Server boot failed:', e);
        }
    }

    public async executeGlobalScript(script: string): Promise<void> {
        if (!this._isEnabled || this._connections.size === 0) return;
        for (const ws of this._connections) {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(script);
            }
        }
    }

    public async createNewConversation(): Promise<void> {
        if (!this._isEnabled) return;
        const newChatScript = `
            (function() {
                const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
                const newChatBtn = buttons.find(b => {
                    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                    const title = (b.getAttribute('title') || '').toLowerCase();
                    const txt = (b.textContent || '').toLowerCase();
                    return aria.includes('new chat') || title.includes('new') || txt.includes('new chat');
                }) || document.querySelector('.monaco-pane-view .header-actions [title*="New"]') 
                   || document.querySelector('[class*="chat"] .header-actions button:first-of-type')
                   || (document.querySelector('a[aria-label^="New Chat"] svg') ? document.querySelector('a[aria-label^="New Chat"] svg').closest('button, a') : null);
                
                if (newChatBtn) {
                    newChatBtn.click();
                } else {
                    console.warn('Native Backdoor: Could not find New Chat button via structural locators');
                }
            })();
        `;
        await this.executeGlobalScript(newChatScript);
    }

    public async isUITargetReady(): Promise<boolean> {
        // Without bi-directional communication, if the backdoor is connected,
        // we signal the PollingEngine to proceed. The injectPrompt payload contains auto-retries.
        return this.isConnected();
    }

    public async injectPrompt(prompt: string): Promise<boolean> {
        if (!this._isEnabled || !this.isConnected()) return false;
        
        const escapedPrompt = JSON.stringify(prompt);
        
        const injectScript = `
            (function() {
                let attempts = 0;
                const checkInterval = setInterval(() => {
                    const textarea = document.querySelector('.chat-view textarea, .monaco-pane-view textarea, textarea');
                    if (textarea) {
                        clearInterval(checkInterval);
                        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
                        nativeInputValueSetter.call(textarea, ${escapedPrompt});
                        textarea.dispatchEvent(new Event('input', { bubbles: true }));

                        setTimeout(() => {
                            function simulateResilientClick(button) {
                                button.click();
                                button.focus();
                                button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
                            }

                            const submitBtn = document.querySelector('.chat-view button[title="Send"], .chat-view button[aria-label*="Submit"], .chat-view .submit-button, [class*="send"]');
                            if (submitBtn && submitBtn.checkVisibility && submitBtn.checkVisibility()) {
                                simulateResilientClick(submitBtn);
                            } else {
                                const form = textarea.closest('form');
                                if (form) {
                                    form.requestSubmit();
                                } else {
                                    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
                                }
                            }
                        }, 500);
                    } else {
                        attempts++;
                        if (attempts > 30) {
                            clearInterval(checkInterval);
                            console.error('Native Backdoor: Textarea hydration timeout during injection.');
                        }
                    }
                }, 500);
            })();
        `;
        
        await this.executeGlobalScript(injectScript);
        return true; // Sent to client for async polling execution
    }
}
