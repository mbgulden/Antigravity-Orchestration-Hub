## 2024-04-08 - Context Tracker Event Loop Blocking
**Learning:** Attaching synchronous `fs.readFileSync` or `fs.writeFileSync` inside high-frequency events like VS Code`s `onDidChangeTextDocument` causes the Extension Host event loop to block, leading to typed lag and jank for the user.
**Action:** Always prefer `fs.promises` or callback-based I/O operations for background logic such as heartbeats, telemetry, and persisting state, especially when triggered by frequent callbacks.
## 2024-05-18 - SwarmLockManager Synchronous IO Bottleneck
**Learning:** `fs.readFileSync` and `fs.writeFileSync` in `SwarmLockManager` were called synchronously during high-frequency Extension Host events (like `onWillSaveTextDocument`), causing UI jank. Even if cached, the initial or invalidation read blocked the main thread.
**Action:** Use `fs.promises.readFile` and `fs.promises.writeFile` to proactively load cache in the background, making high-frequency `isLocked` checks purely cache-driven and instantaneous.
