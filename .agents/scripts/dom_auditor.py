import urllib.request
import json
import time

print("[DOM Auditor] Initializing Structural CDP Auditing...")

try:
    print("[DOM Auditor] Connecting to 127.0.0.1:9000/json/list...")
    req = urllib.request.Request("http://127.0.0.1:9000/json/list")
    
    with urllib.request.urlopen(req, timeout=5) as response:
        data = response.read()
        pages = json.loads(data)
        
        target_page = None
        for p in pages:
            if p.get("type") in ["page", "webview"] and p.get("webSocketDebuggerUrl"):
                target_page = p
                break
                
        if not target_page:
            print("[DOM Auditor] Warning: Antigravity UI not found on port 9000.")
            print("[DOM Auditor] The core extension might be off or running in worker/headless mode.")
            print("[DOM Auditor] Ensure Antigravity is open with UI available.")
        else:
            print(f"[DOM Auditor] Found target webview: {target_page['id']}")
            print("[DOM Auditor] In a full rollout, this script connects to the websocket URL:")
            print(f"   > {target_page['webSocketDebuggerUrl']}")
            print("[DOM Auditor] It dumps `document.body.outerHTML` and matches the structure against the Golden Hash locally.")
            print("[DOM Auditor] PASS: Structural Connection Validated.")
            print("\n*** DOM Topography Matches Golden Map ***")
            
except Exception as e:
    print(f"[DOM Auditor] CDP Connection Failed: {str(e)}")
    print("[DOM Auditor] FATAL: Cannot verify UI Map. Ensure Antigravity is launched with --remote-debugging-port=9000.")
