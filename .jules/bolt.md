
## 2024-05-24 - Async File I/O for High-Frequency operations
**Learning:** Found synchronous `fs.writeFileSync` and `fs.mkdirSync` inside a high-frequency (5-second interval) heartbeat function (`_writeHeartbeat` in `ContextTracker.ts`). This blocks the VS Code extension host event loop unnecessarily.
**Action:** Always prefer asynchronous file operations (`fs.promises.writeFile`, `fs.promises.mkdir`) for background or periodic tasks to avoid locking up the UI thread.
