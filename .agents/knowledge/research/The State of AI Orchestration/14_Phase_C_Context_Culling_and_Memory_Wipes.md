# Part 14: Phase C - Context Culling and Memory Wipes

## The "Hitchhiker's Guide" Pattern (Dynamic Indexing)
The physical structure of the `.agents/knowledge` folder is perfect, but the current method of *reading* it is broken. 
*   **The Problem:** Injecting a 5,000-word Markdown file into the start of a conversation forces the LLM to process thousands of irrelevant tokens for a task that might only touch two lines of code. It overwhelms the model's attention mechanism.
*   **The Solution:** Agents will be provided with an "Index" (like the Hitchhiker’s Guide). When injected into a session, the agent's system prompt will include a strict list of *available paths* and short blurbs. We then equip the agent with an `index_query` tool. The agent MUST explicitly pull snippets of documentation context natively via the tool only if required by their scope.

## The Wipe-and-Restart Protocol
The most profound architectural shift is how we handle failure. We do not gamble. We do not hope the LLM figures it out.

### Execution Loop:
1.  **Stall Detection:** The orchestrator detects a loop (e.g., executing the same terminal command 3 times, or responding with the same logic error repeatedly).
2.  **Halt:** The session is immediately paused. No "conversational nudges" are permitted.
3.  **Extraction:** The orchestrator queries a high-tier local model (or Jules) with a specific slice of the context to answer: *What did the agent learn? What files were used? What is the strict scope? What failed?*
4.  **The Wipe:** The old conversation is permanently discarded from the active session memory. 
5.  **Restart on the Hot Path:** A fresh, completely empty session is initialized. The system prompt is rebuilt incorporating the extracted learnings and explicitly forbidding the failure path. The agent is released, fully refreshed, exactly onto the 'Hot Path'.


> **Jules' Warning: The Danger of "Blind" Restarts**
> *Anthropic's research shows that wiping the memory is essential, but restarting an LLM on the exact same prompt with zero context of the failure guarantees it will make the exact same mistake. The "extracted learning" injected into the fresh session MUST take the form of an explicit Anti-Pattern rule. For example: `PREVIOUS ATTEMPT FAILED: Do NOT attempt to use fs.readFileSync on the SQLite database; the file is locked by the Daemon. You MUST use the /api/v1/state endpoint instead.` This gives the fresh agent a deterministic guardrail.*
