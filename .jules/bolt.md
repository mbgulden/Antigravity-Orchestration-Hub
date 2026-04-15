## 2024-04-08 - Context Tracker Event Loop Blocking
**Learning:** Attaching synchronous `fs.readFileSync` or `fs.writeFileSync` inside high-frequency events like VS Code`s `onDidChangeTextDocument` causes the Extension Host event loop to block, leading to typed lag and jank for the user.
**Action:** Always prefer `fs.promises` or callback-based I/O operations for background logic such as heartbeats, telemetry, and persisting state, especially when triggered by frequent callbacks.

## 2024-04-10 - Concurrency Risks with Async File Writes
**Learning:** Replacing `fs.writeFileSync` with fire-and-forget `fs.promises.writeFile` in concurrency-critical components (like lock managers) introduces data races. If multiple async writes occur sequentially without waiting, they can interleave or corrupt the JSON file, destroying the lock state.
**Action:** Always implement a Promise-based write queue (`this._writeQueue = this._writeQueue.then(...)`) to guarantee sequential file writes when converting blocking code to non-blocking code.
