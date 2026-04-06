# Report: Real-time Swarm Action Visualization for Dashboard

**Date:** April 5, 2026
**Target Architecture:** React Dashboard (`http://localhost:5174/`) 
**Topic:** Implementing True Real-Time Visualization of Handoffs and Telemetry

## 1. Conceptual Architecture
To bring the "pulse" of the Swarm into the dashboard in genuine real-time, the architecture must transition from a "Pull" (polling) model to a "Push" (event-driven) model. The Swarm Visualization engine should act as a multi-modal glass pane observing three core flows:

1. **System Telemetry:** The structural handoffs (`Phase 2 -> Phase 3`, `Git Push`, `Jules Spawn`).
2. **Local Agent Stream (Antigravity):** The real-time thoughts, tool calls, and file-diffs generated inside the IDE.
3. **Cloud Agent Stream (Jules):** The review comments and webhook status checks from GitHub/Jules APIs.

## 2. Upgrading Data Flow Protocol
Currently, `App.tsx` runs a massive `useEffect` block that executes five concurrent `fetch()` requests every 2000 milliseconds to the Python Supervisor on ports `5001`/`5002`.

### Recommended Path: Socket.io / WebSocket
1. **Python Supervisor (Backend):** Upgrade the basic Flask server to use `Flask-SocketIO`. Wrap the existing `log_telemetry` and `execute_db` functions to selectively emit WebSocket events.
    ```python
    def log_telemetry(msg, level):
        # Existing DB save...
        socketio.emit('new_telemetry', {'msg': msg, 'level': level})
    ```
2. **React Frontend (App.tsx):** Integrate `socket.io-client`. The frontend establishes a single persistent connection. Whenever a new action occurs in the Swarm, the dashboard receives it instantly and appends it to the UI state, bypassing the 2-second heartbeat delay.

## 3. Visual Representation via ReactFlow
With live data streaming, `ReactFlow` can be supercharged. Instead of static blocks for "Active Dispatches," you can map the Swarm like a neural network.

*   **Dynamic Node Spawning:** As Jules decomposes a Master Scope into tasks, emit an event containing the DAG (Directed Acyclic Graph) of the tasks. ReactFlow can natively render a connected tree of these nodes instantly.
*   **Node Animation:** Use ReactFlow's animated edges feature (`animated: true`). When the Supervisor hands off control (Phase 3), the visual edge connecting the "Antigravity Node" to the "Jules Review Node" can animate with flowing dashed lines, signaling data transfer.
*   **Live Lock Indicators:** Since you are tracking `active_phase` and `mutex` locks, when Antigravity locks a file (e.g., `src/App.tsx`), pulse that specific node in the dependency graph red to indicate lock acquisition.

## 4. Bridging IDE-to-UI Streaming
The missing link for visual action is seeing Antigravity "type". Because Antigravity operates inside the VS Code WebView, the Dashboard does not inherently know what the AI's internal dialogue is until it saves a file.

### Implementation Solution:
Leverage the extension's `CDPHandler.ts` (Chrome DevTools Protocol).
The extension can be instructed to listen to `.chat-tool-response` updates in the IDE's DOM. As the text streams in, the `PollingEngine.ts` can fire micro-payloads (or use a local extension WebSocket proxy) to the Python Supervisor, which then proxies that text stream directly into the Dashboard's "Live Execution Fabric."

## 5. Security & Intervention Considerations
Real-time streaming enables zero-latency intervention. If the user notices the IDE Agent hallucinating on the live stream view, they can press the existing **HALT** or **PAUSE** buttons natively added to the Dashboard.

Since the DOM update is asynchronous with the Python state machine, hitting PAUSE mid-stream will signal the extension to issue a keyboard `{ key: 'Escape' }` interrupt to the LLM generation via CDP, cleanly snapping the agent out of the hallucination before it touches the filesystem or wastes token quotas.
