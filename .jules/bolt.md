## 2024-04-08 - Context Tracker Event Loop Blocking
**Learning:** Attaching synchronous `fs.readFileSync` or `fs.writeFileSync` inside high-frequency events like VS Code`s `onDidChangeTextDocument` causes the Extension Host event loop to block, leading to typed lag and jank for the user.
**Action:** Always prefer `fs.promises` or callback-based I/O operations for background logic such as heartbeats, telemetry, and persisting state, especially when triggered by frequent callbacks.
## 2024-04-14 - React Performance: String-to-React Node Arrays
**Learning:** Functions that parse large strings and return arrays of React nodes (like `formatThoughtStream` creating `<span>` tags from 5000+ char strings) cause significant CPU overhead and garbage collection jank if executed on every render cycle.
**Action:** Always wrap heavy string-to-JSX parsing functions in `useMemo` hooks with a strict dependency array to prevent Extension Host/UI thread blocking during high-frequency telemetry updates.

## 2024-04-13 - String Concatenation Performance
**Learning:** Building large HTML blocks using repeated `+=` string concatenation inside loops creates many intermediate string objects, increasing memory pressure and garbage collection overhead in the V8 engine (used by VS Code/Electron).
**Action:** Use `.map().join('')` to build strings from arrays, which allows the engine to pre-calculate the total size and perform a single allocation, improving both CPU and memory efficiency.

## 2024-05-18 - ReactFlow Performance with High-Frequency Telemetry
**Learning:** Passing unmemoized, dynamically derived arrays (like mapping state arrays to ReactFlow `nodes` and `edges`) breaks referential equality on every component render. When the parent component receives high-frequency updates (e.g., character-by-character telemetry streams), ReactFlow triggers deep and heavy graph layout recalculations for every tick, completely blocking the Extension Host / UI thread.
**Action:** When passing derived structural object arrays (like nodes and edges) to complex layout components like ReactFlow, always wrap them in `useMemo` with appropriate dependency arrays to preserve referential equality and prevent massive layout thrashing.
