import * as vscode from 'vscode';
import WebSocket = require('ws');
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

export interface CDPTrafficEvent {
    type: 'click' | 'block' | 'reload' | 'heartbeat_fail';
    message: string;
}

const BASE_PORT = 9000;
const PORT_RANGE = 3;

/** Heartbeat interval increased to 15s to reduce false timeouts */
const HEARTBEAT_INTERVAL_MS = 15000;

/** Maximum time to wait for a CDP evaluate response */
const EVALUATE_TIMEOUT_MS = 3000;

/**
 * CDPHandler manages WebSocket connections to Antigravity's Chromium
 * debugging targets and injects the auto-accept payload via Runtime.evaluate.
 *
 * Key resilience features:
 * - Automatic reconnection when WebSocket connections drop
 * - Re-injection tracking for pages that were previously injected
 * - Connection health reporting for the PollingEngine
 */
export class CDPHandler {
    private _connections = new Map<string, { ws: WebSocket, injected: boolean }>();
    private _isEnabled = false;
    private _msgId = 1;

    /** Tracks IDs of pages that were previously successfully injected */
    private _previouslyInjected = new Set<string>();

    /** Count of consecutive scan failures for health reporting */
    private _consecutiveFailures = 0;

    constructor() { }

    /**
     * Returns true if at least one WebSocket is open and injected.
     * Used by PollingEngine to decide whether to trigger reconnection.
     */
    public isConnected(): boolean {
        for (const [, conn] of this._connections) {
            if (conn.ws.readyState === WebSocket.OPEN && conn.injected) {
                return true;
            }
        }
        return false;
    }

    /**
     * Returns the count of consecutive scan failures for diagnostics.
     */
    public getConsecutiveFailures(): number {
        return this._consecutiveFailures;
    }



    /**
     * Checks if CDP is reachable and detects if multiple windows are open.
     */
    public async checkCDPStatus(): Promise<{active: boolean, multipleWindows: boolean}> {
        const hosts = ['127.0.0.1', 'localhost', '::1'];
        const portCandidates = this._buildPortList();

        for (const port of portCandidates) {
            for (const host of hosts) {
                try {
                    const pages = await this._getPages(port, host);
                    if (pages.length > 0) {
                        const mainWindowCount = pages.filter(p => p.type === 'page' && p.url && p.url.includes('workbench.html')).length;
                        return { active: true, multipleWindows: mainWindowCount > 1 };
                    }
                } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
            }
        }
        return { active: false, multipleWindows: false };
    }

    /** Legacy wrapper */
    public async isCDPAvailable(): Promise<boolean> {
        const status = await this.checkCDPStatus();
        return status.active;
    }

    /**
     * Scans for open WebViews and injects the handler.
     * Resets failure counter on successful scan.
     */
    public async start(context: vscode.ExtensionContext): Promise<void> {
        this._isEnabled = true;
        await this._scanAndInject(context);
    }

    /**
     * Explicit reconnection — re-scans for targets and re-injects.
     * Called by PollingEngine when isConnected() returns false.
     */
    public async reconnect(context: vscode.ExtensionContext): Promise<void> {
        if (!this._isEnabled) return;
        console.log('[Auto-Continue CDP] Attempting reconnection...');
        await this._scanAndInject(context);
    }

    public async stop(): Promise<void> {
        this._isEnabled = false;
        for (const [id, conn] of this._connections) {
            try {
                await this._evaluate(id, 'if(window.__autoAcceptStop) window.__autoAcceptStop()');
                conn.ws.close();
            } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
        }
        this._connections.clear();
    }

    /**
     * Executes a script across all currently connected CDP injection targets.
     */
    public async executeGlobalScript(script: string): Promise<void> {
        if (!this._isEnabled) return;
        const promises: Promise<any>[] = [];
        for (const [id, conn] of this._connections) {
            if (conn.ws.readyState !== WebSocket.OPEN) continue;
            promises.push(this._evaluate(id, script).catch(e => {
                console.log(`[Auto-Continue CDP] Global script fail on ${id}:`, e);
            }));
        }
        await Promise.all(promises);
    }

    /** Builds a deduplicated list of candidate CDP ports */
    private _buildPortList(): Set<number> {
        const standardPorts = [9000, 9222, 9229, 5858];
        const portCandidates = new Set<number>([...standardPorts]);
        for (let p = BASE_PORT - PORT_RANGE; p <= BASE_PORT + PORT_RANGE; p++) portCandidates.add(p);
        return portCandidates;
    }

    /**
     * Core scan-and-inject loop. Shared between start() and reconnect().
     */
    private async _scanAndInject(context: vscode.ExtensionContext): Promise<void> {
        const hosts = ['127.0.0.1', 'localhost', '::1'];
        const portCandidates = this._buildPortList();
        let foundAny = false;

        for (const port of portCandidates) {
            for (const host of hosts) {
                try {
                    const pages = await this._getPages(port, host);
                    for (const page of pages) {
                        const id = `${port}:${page.id}`;
                        if (!this._connections.has(id)) {
                            const wsUrl = page.webSocketDebuggerUrl;
                            await this._connect(id, wsUrl);
                        }
                        await this._inject(id, context);
                        foundAny = true;
                    }
                    if (pages.length > 0) break;
                } catch (e) {
                    // Ignore port scanning errors
                }
            }
        }

        if (foundAny) {
            this._consecutiveFailures = 0;
        } else {
            this._consecutiveFailures++;
        }
    }

    private async _getPages(port: number, host: string = '127.0.0.1'): Promise<any[]> {
        return new Promise((resolve) => {
            const req = http.get({ hostname: host, port, path: '/json/list', timeout: 500 }, (res) => {
                let body = '';
                res.on('data', chunk => body += chunk);
                res.on('end', () => {
                    try {
                        const pages = JSON.parse(body);
                        const filtered = pages.filter((p: any) => {
                            if (!p.webSocketDebuggerUrl) return false;
                            if (p.type !== 'page' && p.type !== 'webview') return false;
                            const url = (p.url || '').toLowerCase();
                            if (url.startsWith('devtools://') || url.startsWith('chrome-devtools://')) return false;
                            return true;
                        });
                        resolve(filtered);
                    } catch (e) { resolve([]); }
                });
            });
            req.on('error', () => resolve([]));
            req.on('timeout', () => { req.destroy(); resolve([]); });
        });
    }

    private async _connect(id: string, url: string): Promise<boolean> {
        return new Promise((resolve) => {
            const ws = new WebSocket(url);
            
            let isAlive = true;
            const heartbeatInterval = setInterval(() => {
                if (ws.readyState !== WebSocket.OPEN) return;
                if (!isAlive) {
                    console.log(`[Auto-Continue CDP] Heartbeat timeout for ${id}, terminating`);
                    ws.terminate();
                    return;
                }
                isAlive = false;
                ws.ping();
            }, HEARTBEAT_INTERVAL_MS);

            ws.on('pong', () => { isAlive = true; });

            ws.on('open', () => {
                this._connections.set(id, { ws, injected: false });
                console.log(`[Auto-Continue CDP] Connected to page ${id}`);
                resolve(true);
            });
            ws.on('error', (err) => {
                console.debug(`[Auto-Continue CDP] Connection error for ${id}:`, err.message);
                clearInterval(heartbeatInterval);
                resolve(false);
            });
            ws.on('close', () => {
                clearInterval(heartbeatInterval);
                this._connections.delete(id);
                console.log(`[Auto-Continue CDP] Connection closed for ${id}`);
            });
        });
    }

    private async _inject(id: string, context: vscode.ExtensionContext): Promise<void> {
        const conn = this._connections.get(id);
        if (!conn) return;

        if (!conn.injected) {
            conn.injected = true;
            this._previouslyInjected.add(id);
            console.log(`[Auto-Continue CDP] Marked active session on ${id}`);
        }
    }

    /**
     * Resiliently clicks the "New Chat" button structurally to start a fresh agent conversation.
     */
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
                    console.warn('Auto-Continue CDP: Could not find New Chat button via structural locators');
                }
            })();
        `;
        await this.executeGlobalScript(newChatScript);
    }

    /**
     * Injects a prompt comprehensively with fallback resilient pointer event clicking to force React to update.
     */
    public async injectPrompt(prompt: string): Promise<void> {
        if (!this._isEnabled) return;
        const injectScript = `
            (function() {
                const textarea = document.querySelector('.chat-view textarea, .monaco-pane-view textarea, textarea');
                if (textarea) {
                    // Because React tracks the internal value, we must emulate native input
                    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
                    nativeInputValueSetter.call(textarea, ${JSON.stringify(prompt)});
                    textarea.dispatchEvent(new Event('input', { bubbles: true }));

                    // Encyclopedia: PointerEvents & Overlay bypass for the physical submit click
                    setTimeout(() => {
                        function simulateResilientClick(button) {
                            const rect = button.getBoundingClientRect();
                            const cx = rect.left + rect.width / 2;
                            const cy = rect.top + rect.height / 2;
                            const topElement = document.elementFromPoint(cx, cy);
                            let originalPointerEvents = null;
                            
                            if (topElement && topElement !== button && !button.contains(topElement)) {
                                originalPointerEvents = topElement.style.pointerEvents;
                                topElement.style.pointerEvents = 'none';
                            }
                            
                            const opts = { bubbles: true, cancelable: true, view: window };
                            button.dispatchEvent(new PointerEvent('pointerdown', opts));
                            button.dispatchEvent(new MouseEvent('mousedown', opts));
                            button.dispatchEvent(new PointerEvent('pointerup', opts));
                            button.dispatchEvent(new MouseEvent('mouseup', opts));
                            
                            button.click();
                            button.focus();
                            button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
                            
                            if (topElement && originalPointerEvents !== null) {
                                topElement.style.pointerEvents = originalPointerEvents;
                            }
                        }

                        const submitBtn = document.querySelector('.chat-view button[title="Send"], .chat-view button[aria-label*="Submit"], .chat-view .submit-button, [class*="send"]');
                        if (submitBtn && submitBtn.checkVisibility && submitBtn.checkVisibility()) {
                            simulateResilientClick(submitBtn);
                        } else {
                            const form = textarea.closest('form');
                            if (form) {
                                form.requestSubmit();
                            } else {
                                // Ultimate fallback: dispatch native event
                                textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
                            }
                        }
                    }, 500);
                } else {
                    console.error('Auto-Continue CDP: Textarea not found for injection');
                }
            })();
        `;
        await this.executeGlobalScript(injectScript);
    }

    private async _evaluate(id: string, expression: string): Promise<any> {
        const conn = this._connections.get(id);
        if (!conn || conn.ws.readyState !== WebSocket.OPEN) return undefined;

        return new Promise((resolve, reject) => {
            const currentId = this._msgId++;
            const timeout = setTimeout(() => reject(new Error('CDP Timeout')), EVALUATE_TIMEOUT_MS);

            const onMessage = (data: WebSocket.Data) => {
                try {
                    const msg = JSON.parse(data.toString());
                    if (msg.id === currentId) {
                        conn.ws.off('message', onMessage);
                        clearTimeout(timeout);
                        if (msg.error || msg.result?.exceptionDetails) {
                            reject(new Error(`CDP Error: ${JSON.stringify(msg.error || msg.result?.exceptionDetails)}`));
                        } else {
                            resolve(msg.result);
                        }
                    }
                } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
            };

            conn.ws.on('message', onMessage);
            conn.ws.send(JSON.stringify({
                id: currentId,
                method: 'Runtime.evaluate',
                params: { expression, userGesture: true, awaitPromise: true }
            }));
        });
    }
}
