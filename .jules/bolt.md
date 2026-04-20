## 2024-04-08 - Context Tracker Event Loop Blocking
**Learning:** Attaching synchronous `fs.readFileSync` or `fs.writeFileSync` inside high-frequency events like VS Code`s `onDidChangeTextDocument` causes the Extension Host event loop to block, leading to typed lag and jank for the user.
**Action:** Always prefer `fs.promises` or callback-based I/O operations for background logic such as heartbeats, telemetry, and persisting state, especially when triggered by frequent callbacks.
## 2024-04-14 - React Performance: String-to-React Node Arrays
**Learning:** Functions that parse large strings and return arrays of React nodes (like `formatThoughtStream` creating `<span>` tags from 5000+ char strings) cause significant CPU overhead and garbage collection jank if executed on every render cycle.
**Action:** Always wrap heavy string-to-JSX parsing functions in `useMemo` hooks with a strict dependency array to prevent Extension Host/UI thread blocking during high-frequency telemetry updates.

## 2024-04-13 - String Concatenation Performance
**Learning:** Building large HTML blocks using repeated `+=` string concatenation inside loops creates many intermediate string objects, increasing memory pressure and garbage collection overhead in the V8 engine (used by VS Code/Electron).
**Action:** Use `.map().join('')` to build strings from arrays, which allows the engine to pre-calculate the total size and perform a single allocation, improving both CPU and memory efficiency.
## 2024-05-18 - ReactFlow Memoization
**Learning:** Passing unmemoized object/array literals (like `initialNodes` or `initialEdges` mapped from props) into ReactFlow triggers deep and expensive internal recalculations of the node/edge graphs on every re-render of the parent, which is particularly destructive when the parent has high-frequency state updates like a telemetry stream.
**Action:** Always wrap derived structural object arrays (`nodes` and `edges`) in `useMemo` with minimal dependency arrays when passing them to ReactFlow to preserve referential equality across renders where the node data hasn't structurally changed.
