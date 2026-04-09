# Phase 3: The Phoenix Protocol Bridge

**Status:** Fully Deployed in Production

## Core Concept
Resurrecting dead or frozen extension instances is completely decoupled from unreliable OS-level window manager APIs (`System.Windows.Forms.SendKeys`) or the remote debugging flags. Instead, the UI resurrection utilizes the established WebSocket pipeline.

- **The Failsafe Mechanism:** If the Extension Host locks up, background watcher scripts (the Phoenix Protocol pipeline inside `.antigravity/trigger_reload.ps1`) initiate the "Backup 0: RAW NATIVE BACKDOOR INJECTION".
- **Execution Path:** The external diagnostic script simply invokes `node reload.js`. This script acts as a raw WebSocket client connecting to the `ws://127.0.0.1:5005/backdoor` hook already buried in the IDE DOM. 
- **The Raw Command:** The node script drops the `window.location.reload()` payload synchronously. 
- **Resiliency Achieved:** This completely purges the notion of "Nuclear Restarts" (killing and restarting the entire `.exe` process) which previously obliterated active work in entirely distinct, unaffected projects running concurrently on the workstation. The reload is now scoped cleanly to the specific frozen window renderer.
