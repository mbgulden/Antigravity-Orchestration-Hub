# Deep Dive 2: Phone & External Agent Interactivity

A key requirement in your architecture was establishing a method for interacting with your sovereign cluster and current Dev Environment from your phone, at any time, with a great experience. 

Because of the architectural separation established by the Antigravity Hub, there are now two native paths to accomplish this: **The Synchronous Sync Hub** and the **Dashboard Cloudflare Relay**.

### Path 1: The Commander Dashboard Relay 
Thanks to the static compilation fix we just completed, your `Commander Dashboard` is no longer bound to flaky Antigravity.exe terminal extensions. It runs on a dedicated static port `5174` (fronted by the Python daemon on `5001/5002`). 

**Execution Steps for Mobile Interactivity**:
1. You can bind `localhost:5174` and `localhost:5001` via **Tailscale Funnels** or **Cloudflare Tunnels**. 
2. You create a PWA (Progressive Web App) shortcut to this tunnel on your phone.
3. When you open the shortcut, the React Dashboard connects gracefully over SSE (Server-Sent Events) and provides you the live thought stream.
4. If you spot Jules spiraling down a rabbit hole, you type a prompt on your phone and press "Dispatch".
5. The API relays your message securely over the Tunnel to your Daemon -> The Daemon triggers the Antigravity.exe Ext -> The Antigravity.exe Ext invokes `cdpHandler.injectPrompt(msg)` -> Your physical PC executes the interruption.

### Path 2: The Dropbox Sync Engine (Offline-First Interaction)
If you don't want to rely on live network tunnels, your `.agents/skills` framework and the internal `SyncEngine.ts` allows asynchronous control.

The `SyncEngine.ts` runs inside your local IDE on a background `setInterval`. Its sole purpose is to watch the `.gemini/antigravity` profile and bidirectionally sync it with your `Dropbox/Workspace/.antigravity/gemini_sync` folder.

**The Workflow:**
1. Open the Dropbox app on your phone.
2. Edit a `.txt` or `.md` instruction artifact in the `gemini_sync` folder. 
3. Within 5 minutes, `SyncEngine.ts` downloads your changes live to your workstation.
4. Your active Swarm Orchestrator process reads the artifact file changes, interrupts the active worker, and alters course according to your phone-edited markdown file!

### Enabling External AI Agents
The system exposes explicit REST APIs and file-based contracts. If you want a separate Google Antigravity persona to "orchestrate" the app remotely, you just point that persona at your Supervisor Daemon's REST endpoints or give it tool access to the Dropbox synced folder. It operates under the exact same laws of physics as you do.
