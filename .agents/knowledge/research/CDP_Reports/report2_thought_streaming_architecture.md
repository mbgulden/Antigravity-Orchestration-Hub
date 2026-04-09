# Deep Dive 1: "Thought Streaming" Architecture 

One of the most impressive technical feats in the Antigravity Hub is how it extracts data from highly sandboxed, isolated webviews (like the Chat sidebar) without needing official API access from Antigravity.exe extension developers.

## How it Works

Instead of trying to hook into Antigravity.exe's extension API (which blocks extensions from reading each other's activity), Antigravity approaches the problem from the outside using a **MutationObserver Proxy**.

1. **The Injection**: Through the Chrome debug port (`localhost:9000-9003`), the Hub injects the `auto_accept.ts` script into the Antigravity.exe webview.
2. **The Observer**: The script attaches a `MutationObserver` directly to the `document.body` and searches for physical `characterData` additions. This means every time the LLM streams a single token, and React renders that token on the screen, the Observer catches the newly drawn text.
3. **The Buffer Pipeline**: Instead of flooding Antigravity.exe with requests, it buffers chunks of text dynamically and batches them into a 500ms `setTimeout()`.
4. **The Network Hop**: It then uses standard `fetch()` API physically originating *from inside the Antigravity.exe Webview* to fire a POST Request `http://localhost:5001/api/thought_stream` back out to the standalone Python/Node Supervisor Daemon.

## Code Example: The Core Lever

This is the exact lever pulled in `auto_accept.ts` that enables the live thought stream:

```typescript
const ideObserver = new MutationObserver((mutations) => {
    let addedText = '';
    mutations.forEach(m => {
        if (m.type === 'characterData') addedText += (m.target.nodeValue || '');
        else if (m.type === 'childList') {
            m.addedNodes.forEach(n => {
                if (n.nodeType === 3) addedText += (n.nodeValue || '');
            });
        }
    });

    if (addedText.length > 0) {
        state._thoughtBuffer += addedText;
        if (!state._thoughtTimer) {
            state._thoughtTimer = setTimeout(() => {
                fetch(\`http://localhost:5001/api/thought_stream\`, {
                    method: 'POST',
                    body: JSON.stringify({text: state._thoughtBuffer})
                });
            }, 500);
        }
    }
});

// Leverages CSS locators to bind purely to the active pane
const chatRoot = document.querySelector('.chat-view') || document.querySelector('.monaco-pane-view');
ideObserver.observe(chatRoot, {characterData: true, childList: true, subtree: true});
```

Because of this system, you can open your Antigravity Dashboard on your phone, sit back on your couch, and watch the "Megastream" of thoughts literally stream character-by-character as Jules/Cline solves your code.
