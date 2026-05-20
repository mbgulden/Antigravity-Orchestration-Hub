## 2024-04-08 - Context Tracker Event Loop Blocking
**Learning:** Attaching synchronous `fs.readFileSync` or `fs.writeFileSync` inside high-frequency events like VS Code`s `onDidChangeTextDocument` causes the Extension Host event loop to block, leading to typed lag and jank for the user.
**Action:** Always prefer `fs.promises` or callback-based I/O operations for background logic such as heartbeats, telemetry, and persisting state, especially when triggered by frequent callbacks.
## 2024-04-14 - React Performance: String-to-React Node Arrays
**Learning:** Functions that parse large strings and return arrays of React nodes (like `formatThoughtStream` creating `<span>` tags from 5000+ char strings) cause significant CPU overhead and garbage collection jank if executed on every render cycle.
**Action:** Always wrap heavy string-to-JSX parsing functions in `useMemo` hooks with a strict dependency array to prevent Extension Host/UI thread blocking during high-frequency telemetry updates.

## 2024-04-13 - String Concatenation Performance
**Learning:** Building large HTML blocks using repeated `+=` string concatenation inside loops creates many intermediate string objects, increasing memory pressure and garbage collection overhead in the V8 engine (used by VS Code/Electron).
**Action:** Use `.map().join('')` to build strings from arrays, which allows the engine to pre-calculate the total size and perform a single allocation, improving both CPU and memory efficiency.

## 2024-04-16 - ReactFlow Nodes and Edges Re-renders
**Learning:** Creating complex object arrays like nodes and edges directly in the render body of a component causes them to be recreated on every render. For components like `ReactFlow`, receiving new object references (even if the structural data is the same) forces the entire graph to recalculate and re-render, leading to lag when parent components re-render frequently.
**Action:** Always wrap derived structural object arrays passed to heavy child components like `ReactFlow` in `useMemo` with appropriate dependency arrays to preserve referential equality and prevent unnecessary diff calculations.
## 2024-05-20 - N+1 querySelectorAll Caching
**Learning:** In high-frequency UI injection loops (like `ClickingEngine.ts`), calling `container.querySelectorAll(ACTION_NODE_SELECTOR)` repeatedly on the same container node for multiple target child buttons causes a severe N+1 DOM query bottleneck, lagging the extension host significantly during auto-accept flows.
**Action:** Cache the results of `querySelectorAll` lookups using a `Map<HTMLElement, HTMLElement[]>` keyed by the container element within the local evaluation loop to ensure `O(1)` access for sibling elements.
