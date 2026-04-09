const WebSocket = require('ws');
const ws = new WebSocket('ws://127.0.0.1:5005/backdoor');

ws.on('open', () => {
    console.log("Connected to Backdoor");
    const payload = `
        (function() {
            try {
                const histBtn = document.querySelector('[title="Past Conversations"]') || document.querySelector('[aria-label="Past Conversations"]');
                if (histBtn) {
                    histBtn.click();
                    console.log("Clicked Past Conversations!");
                    
                    // Wait 500ms for Quick Pick to open
                    setTimeout(() => {
                        const input = document.querySelector('.quick-input-filter .monaco-inputbox input');
                        if (input) {
                            input.value = "Restoring Antigravity Extension Stability";
                            input.dispatchEvent(new Event('input', { bubbles: true }));
                            console.log("Typed conversation name!");
                            
                            // Wait 500ms for list to filter
                            setTimeout(() => {
                                const firstItem = document.querySelector('.quick-input-list .monaco-list-row');
                                if (firstItem) {
                                    firstItem.click();
                                    console.log("Selected conversation!");
                                } else {
                                    console.log("No list items found.");
                                }
                            }, 500);
                        } else {
                            console.log("Quick input not found.");
                        }
                    }, 500);
                } else {
                    console.log("Past Conversations button not found.");
                }
            } catch (e) {
                console.error(e);
            }
        })();
    `;
    // We can't see console.logs from the browser easily without returning them,
    // but we can observe the IDE visually or via a websocket return channel if we had one.
    // Let's just execute it and see if the user's IDE reacts!
    ws.send(payload);
    setTimeout(() => { ws.close(); console.log("Done"); }, 2000);
});
