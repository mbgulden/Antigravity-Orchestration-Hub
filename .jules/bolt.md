## 2024-04-08 - Context Tracker Event Loop Blocking
**Learning:** Attaching synchronous `fs.readFileSync` or `fs.writeFileSync` inside high-frequency events like VS Code`s `onDidChangeTextDocument` causes the Extension Host event loop to block, leading to typed lag and jank for the user.
**Action:** Always prefer `fs.promises` or callback-based I/O operations for background logic such as heartbeats, telemetry, and persisting state, especially when triggered by frequent callbacks.
## 2024-04-14 - React Performance: String-to-React Node Arrays
**Learning:** Functions that parse large strings and return arrays of React nodes (like `formatThoughtStream` creating `<span>` tags from 5000+ char strings) cause significant CPU overhead and garbage collection jank if executed on every render cycle.
**Action:** Always wrap heavy string-to-JSX parsing functions in `useMemo` hooks with a strict dependency array to prevent Extension Host/UI thread blocking during high-frequency telemetry updates.

## 2024-04-13 - String Concatenation Performance
**Learning:** Building large HTML blocks using repeated `+=` string concatenation inside loops creates many intermediate string objects, increasing memory pressure and garbage collection overhead in the V8 engine (used by VS Code/Electron).
**Action:** Use `.map().join('')` to build strings from arrays, which allows the engine to pre-calculate the total size and perform a single allocation, improving both CPU and memory efficiency.

## 2026-04-16 - File Write Data Races in Swarm Mutex Logic
**Learning:** In a multi-agent environment where file lock statuses are repeatedly evaluated, using fire-and-forget asynchronous promises to replace synchronous ones (e.g. `fs.promises.writeFile` without tracking) results in Extension Host event loop non-blocking but causes data corruption and race conditions as multiple agents overlap writes.
**Action:** When replacing synchronous file operations with asynchronous ones in concurrency-critical components (like lock managers), always implement a sequential promise-based write queue to ensure data integrity while preserving non-blocking performance.
## 2024-05-08 - ReactFlow Memoization
**Learning:** Structural objects (arrays of Nodes/Edges) passed to `ReactFlow` components trigger heavy internal graph recalculations if referential equality is lost during frequent parent component re-renders (like high-frequency typing or streams).
**Action:** Always wrap arrays derived from props/state into `useMemo` hooks when passing to third-party visualization libraries like ReactFlow to eliminate CPU overhead.
