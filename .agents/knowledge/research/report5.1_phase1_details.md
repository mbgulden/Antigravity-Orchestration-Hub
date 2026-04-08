# Phase 1 Implementation Report: Formalize Webhook Yield & Terminate Watchdogs (Report 5.1)

This report details the surgical modifications required to transition the Antigravity Orchestration Hub from a brittle `FileSystemEventHandler` file-polling system to a deterministic Webhook push-architecture via `/api/yield`.

---

## 1. The Core Architectural Pivot

Currently, both the VS Code Extension (`HandoffProtocol.ts`) and the Python Supervisor (`supervisor_daemon.py`) rely on visually "watching" the file system for a specific file creation or specific regex strings (`[SYS_YIELD]`). 

**The Problem**: 
1. **Race Conditions**: File writing might not be fully flushed by the SSD before the reader attempts a lock, causing read failure.
2. **Infinite Loops**: If the agent writes `[SYS_YIELD]` but fails to proceed, the watchdog repeatedly consumes the yield token infinitely.
3. **Ghost Halts**: If the UI stalls, the timeout occurs resulting in total process failure.

**The Solution**:
Introduce a deterministic execution model: **The Webhook Yield Listener**. Instead of waiting for a file, we force the AI to execute a native network curl to an API endpoint (`/api/yield`) when it completes its thought cycle.

---

## 2. Refactoring the TS Extension Engine (`HandoffProtocol.ts`)

Instead of requiring an external Python dependency for local extension handoffs, the TypeScript engine will spin up a transient Node.js `http` Server specifically configured to await the completion curl.

### [DELETE] Remove Brittle File Watchers
Remove the `waitForFile` loop from `src/engine/HandoffProtocol.ts`:

```typescript
// DELETE this block
private async waitForFile(rootPath: string, filename: string, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
        const filePath = path.join(rootPath, filename);
        let timeElapsed = 0;
        const interval = setInterval(() => {
            if (fs.existsSync(filePath)) {
                clearInterval(interval);
                setTimeout(resolve, 500);
            } else {
                timeElapsed += 1000;
                if (timeElapsed >= timeoutMs) {
                    clearInterval(interval);
                    reject(new Error("Timeout waiting for Agent to create handoff summary file"));
                }
            }
        }, 1000);
    });
}
```

### [NEW] Implement Webhook Listener 

Replace the above block with a native HTTP listener and promise resolver.

```typescript
import * as http from 'http';

// ADD this new block
private async waitForWebhookYield(timeoutMs: number, requiredToken: string): Promise<void> {
    return new Promise((resolve, reject) => {
        let timer: NodeJS.Timeout;

        const server = http.createServer((req, res) => {
            if (req.method === 'POST' && req.url === '/api/yield') {
                let body = '';
                req.on('data', chunk => body += chunk.toString());
                req.on('end', () => {
                    try {
                        const payload = JSON.parse(body);
                        if (payload.token === requiredToken) {
                            res.writeHead(200, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ status: "accepted" }));
                            
                            clearTimeout(timer);
                            server.close(() => resolve());
                        } else {
                            res.writeHead(401, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ error: "Invalid Yield Token" }));
                        }
                    } catch (e) {
                        res.writeHead(400);
                        res.end();
                    }
                });
            } else {
                res.writeHead(404);
                res.end();
            }
        });

        // Listen on a dedicated orchestration port
        server.listen(5003, '127.0.0.1');

        timer = setTimeout(() => {
            server.close(() => reject(new Error("Timeout waiting for generic AI /api/yield CURL webhook.")));
        }, timeoutMs);
    });
}
```

### [MODIFY] Inject Webhook Instructions into the LLM Payload
In `executeHandoff()`, update the final injection prompt to mandate the API call instead of an implicit file creation assumption.

```diff
- const overridePrompt = `... YOU MUST SAVE THIS SUMMARY using your file-writing tools to a new file named \`${uniqueFilename}\` in the root of the workspace. When you are finished, you MUST execute the command: curl.exe -X POST http://localhost:5001/api/cdp/force-yield ...`;
+ const overridePrompt = `... YOU MUST SAVE THIS SUMMARY using your file-writing tools to a new file named \`${uniqueFilename}\`. Upon saving, YOU MUST formally conclude this sequence by executing: curl -X POST http://127.0.0.1:5003/api/yield -H "Content-Type: application/json" -d "{\\"token\\":\\"${timestampIdentifier}\\"}"`;
```

```diff
// Replace file waiting invocation:
- await this.waitForFile(rootPath, uniqueFilename, 120000);
+ await this.waitForWebhookYield(120000, timestampIdentifier);
```

---

## 3. Deprecating Python Watchdogs (`supervisor_daemon.py` / `PollingEngine.ts`)

The Python Supervisor currently monitors `.agents/artifacts/walkthrough.md`. We must transition this endpoint directly into Flask/FastAPI routes.

### Action Steps for Python Dispatchers:
1. **Rip Out `watchdog.events.FileSystemEventHandler`**: Delete the entire class handling file system events. 
2. **Create New Endpoint**: Extend the existing daemon exposed on port `5001/5002`.
   ```python
   @app.route('/api/swarm/yield', methods=['POST'])
   def swarm_yield():
       data = request.json
       agent_id = data.get('agent_id')
       # Mutate state without file I/O latency
       db.execute("UPDATE swarm_state SET status='idle', active_phase=3 WHERE worker_id=?", (agent_id,))
       trigger_jules_handoff(agent_id)
       return jsonify({"status": "acknowledged"}), 200
   ```
3. **Update Multi-Agent SKILL Docs**: The `SKILL.md` provided to the Local Executor must be explicitly rewritten to replace the requirement of printing `[SYS_YIELD]` to stdout. Instead, it must stipulate: 
   *"To explicitly yield control back to the Supervisor upon completion, you MUST invoke the Webhook API via `curl` to `/api/swarm/yield`."*

---

## 4. Verification Check
- Ensure that the TypeScript server explicitly binds to `127.0.0.1` and closes immediately upon resolution to prevent EADDRINUSE conflicts.
- Remove all instances of `[SYS_YIELD]` from the codebase, avoiding any infinite looping regressions on log ingestion.

*Prepared by Antigravity Agent*
