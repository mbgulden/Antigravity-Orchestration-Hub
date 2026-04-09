# The Native Backdoor Strategy (Supersmooth Patching)

While traditional integration strategies relied heavily on polling Chrome DevTools Protocol (CDP) ports (see [02-CDP-Integration.md](./02-CDP-Integration.md)), **Antigravity.exe** introduces a major shift in architecture to provide seamless, uninterrupted UI automation: **The Native DOM Backdoor**.

Because Antigravity.exe is built on top of a customized Visual Studio Code foundation, the standard Electron/VS Code environment still runs under the hood. However, standard extensions are sandbox-isolated from interacting with the main UI Document Object Model (DOM).

To break free from this isolation without triggering the heavy, unreliable performance overhead of constant CDP HTTP polling, the Antigravity Orchestration Hub leverages the **Native Supersmooth Patcher**.

## Why the Native Backdoor Over Traditional CDP?

1. **Event-Driven Real-time Connection**: Traditional CDP polling leaves blind spots (e.g., waiting 1-5 minutes to detect the renderer) and introduces memory overhead. The Backdoor operates via a persistently open WebSocket running directly within the renderer.
2. **Persistence Across Reloads**: Antigravity.exe has built-in code integrity checkers that reset its core files upon cold starts. We use the patching engine to defensively hook `.js` rendering code dynamically without crashing the system logic.
3. **Seamless Conversation Tracking**: When combined with the "Phoenix Protocol", the native backdoor allows the extension to automatically route resuming agents directly into specific chat histories, completely independent of brittle UI macros.

## How It Works

The Native Supersmooth Patcher script (`patch.js`) uses Abstract Syntax Tree (AST) regex parsing to locate the `workbench.js` file inside `Antigravity.exe`'s internal installation directory (`C:\Users\<user>\AppData\Local\Programs\Antigravity\resources\app\out\vs\code\...`). 

It directly injects a lightweight websocket client initialization payload into the workbench script:

```javascript
/* Injected by Antigravity Native Patcher */
(function(){
    // This script bootstraps inside the actual DOM Renderer
    const ws = new WebSocket('ws://127.0.0.1:5005/backdoor');
    
    ws.onmessage = (event) => {
        const command = JSON.parse(event.data);
        if(command.action === 'click_accept') {
            document.querySelectorAll('.auto-continue-btn').forEach(btn => btn.click());
        }
    };
})();
```

Meanwhile, the local node extension (The Hub) serves as the host for this WebSocket Server over `Port 5005`. The moment `Antigravity.exe` boots its renderer, it immediately dials `ws://127.0.0.1:5005/backdoor`. The connection state propagates directly to the Hub's UI (`$(plug) Native Backdoor` vs yellow warnings).

## The CLI: `antigravity` vs `code`

When programmatically triggering reloads, installing `.vsix` packages, or interacting with the host system, you must remember that **Antigravity.exe is a separate application**. It is built on the VS Code base, but command line interactions should use the `antigravity` binary rather than `code`.

```powershell
# WRONG (Installs to VS Code):
code --install-extension hub.vsix --force

# CORRECT (Installs to Antigravity):
antigravity --install-extension hub.vsix --force
```

## The Phoenix Protocol Integration

The Phoenix Protocol leverages the Native Backdoor as the critical mechanism for restarting the application during auto-update. By using `trigger_reload.ps1`, the Orchestrator initiates a "Nuclear Reload". It drops a payload targeting `resume_intent.json` and immediately instructs the backend to WebSocket a UI reload command. Upon boot, the Native Backdoor reads the intent, restores the conversation, and the agent continues.

## Summary 

The Native Backdoor is the foundational method for interacting with Antigravity.exe's DOM efficiently. CDP falls back as a secondary measure, but for reliable event-driven orchestration, you rely completely on the port `5005` channel injected by the Supersmooth Patcher.
