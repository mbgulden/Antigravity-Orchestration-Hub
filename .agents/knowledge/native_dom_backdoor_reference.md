# Native DOM Backdoor Reference

## What is the Native DOM Backdoor?
The Native DOM Backdoor is a persistence mechanism designed to replace the brittle CDP (Chrome DevTools Protocol) connection for DOM manipulation inside the Antigravity Orchestration Hub. 

Instead of relying on random debugging ports (like 9000) that often clash or fail to bind, the Backdoor architecture injects a native Node.js `WebSocket` client directly into the core `workbench.html` of the IDE using the **Supersmooth Patcher**. 

This client constantly polls and connects to a dedicated WebSocket server (`ws://127.0.0.1:5005/backdoor`) hosted directly inside the Antigravity Orchestration Hub extension. 

Any string transmitted from the server to the client is immediately wrapped in a `new Function(event.data)` block and executed **natively** within the IDE renderer (the browser context).

## How to Manipulate the DOM in the Extension
In the Extension Host, you interact with the Backdoor through `CDPHandler.ts` (acting as the Backdoor Server).

```typescript
// Example: Executing a global script from the extension
const cdpHandler = getCDPHandlerInstance();

const payload = `
    (function() {
        // Manipulate any UI elements directly
        const titleBar = document.querySelector('.titlebar');
        titleBar.style.backgroundColor = 'red';
        console.log("DOM manipulation successful!");
    })();
`;

// Executes the payload inside the IDE frontend instantly
await cdpHandler.executeGlobalScript(payload);
```

## How to Manipulate the DOM via External Scripts (Diagnostics)
If you are developing a standalone diagnostic or fallback script (like the Phoenix Protocol's `reload.js`), you can just create a standard WebSocket connection to port `5005`.

```javascript
// Example: External CLI script triggering a window reload
const WebSocket = require('ws');
const ws = new WebSocket('ws://127.0.0.1:5005/backdoor');

ws.on('open', () => {
    console.log("Connected to the Native Backdoor.");
    
    // Transmit raw JavaScript
    ws.send("window.location.reload();");
    
    // Close cleanly
    setTimeout(() => ws.close(), 100);
});
```

## Maintenance & Recovery
- The `native_supersmooth_patcher` skill injects this client script automatically.
- If the hook gets lost (e.g. after a major Antigravity update), run the patch backdoor script:
  ```powershell
  cd ".agents\skills\native_supersmooth_patcher"
  node patch_backdoor.js
  ```
- Because of the built-in auto-reconnect (`setTimeout(connect, 2000)`), the renderer will automatically reconnect to the Extension Server every time you hit "Reload Window".
