# Report 10: Building the Native DOM Backdoor & Phoenix Protocol

## The Concept
By adopting the "Native DOM Backdoor", we no longer need the legacy `--remote-debugging-port` polling. Instead, we have embedded a persistent listener directly into the application shell.

### What It Looks Like in Practice

#### Step 1: The Patch (`workbench.html` modification)
We used the Supersmooth script to append this single block to `workbench.html` before instantiation:
```html
<script>
  (function initAntigravityBackdoor() {
    function connect() {
      const ws = new WebSocket('ws://localhost:5005/backdoor');
      ws.onmessage = (event) => {
        try {
          // The Payload Execution Lever
          // Evaluates incoming JS strings seamlessly within the DOM.
          const execute = new Function(event.data);
          execute();
        } catch (e) {
          console.error("Backdoor execution failed", e);
        }
      };
      ws.onclose = () => setTimeout(connect, 2000); // Auto-reconnect if Daemon crashes
    }
    connect();
  })();
</script>
```

#### Step 2: Running Phoenix Protocol via Backdoor
Currently, the Phoenix Protocol uses CDP to simulate `F1` keystrokes because the global API `vscode.commands` is isolated in the Extension Host, and external CDP cannot easily tap it without brittle IPC.
With the backdoor, we are already inside the main window renderer context. 
Your Orchestrator simply sends this string to the WebSocket:
```javascript
// This string is sent from the Python Daemon when a reload is demanded
window.location.reload(); 
```
*Note*: If `location.reload()` corrupts the extension host, we can still use the backdoor to dispatch physical keyboard events globally, exactly as CDP did, but natively:
```javascript
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F1', keyCode: 112 }));
setTimeout(() => {
    // Inject text into the command palette
    document.activeElement.value = "Developer: Reload Window";
    document.activeElement.dispatchEvent(new Event('input'));
    setTimeout(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13 }));
    }, 100);
}, 200);
```

#### Step 3: Thought Streaming & Orchestrator Interactions
In the CDP paradigm (Report 2), the Orchestrator watches the DOM by injecting a `MutationObserver` every time the IDE connects. 
With the Native Backdoor, we just push the observer payload once. Furthermore, the backdoor *is bidirectional*. The `MutationObserver` doesn't need to use flaky `fetch()` requests; it can just stream tokens directly into the existing `ws` backdoor socket.

### Simplicity & Maintenance
**"Seems like that wouldn't be too hard and would get us exactly what we want, right?"**
Yes. You are absolutely correct. By merging **Supersmooth's injection methodology** with **CDP's dynamic payload capabilities**, we get the best of both worlds. The complexity drops massively. We no longer write diagnostic probes testing ports `9000-9005` or debugging `winnat` blocks. 

If Antigravity.exe is rendering pixels, the backdoor is active.
