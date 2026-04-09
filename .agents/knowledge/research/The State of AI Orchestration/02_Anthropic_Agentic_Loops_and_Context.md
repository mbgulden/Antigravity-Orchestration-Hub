# Part 2: Anthropic's Agentic Loops and Context Management

## Overview
Anthropic’s recent publications on Building Effective AI Agents center around one unyielding philosophy: **Keep it simple, and only use complex agents when absolutely necessary.** They argue that a reliable orchestration isn't built on emergent behavior, but on tightly controlled, iterative loops.

## The Danger of Tool Bloat
Anthropic warns that providing an LLM with too many tools degrades its reasoning capabilities.
*   **Alien Collaborator Theory:** Treat the LLM like a brilliant but literal-minded alien. If you give it 15 tools with generic descriptions, it will guess incorrectly.
*   **Token-Efficient Tools:** Tools must return the absolute minimum required data. If a tool returns a 10MB JSON file, it obliterates the context window and the agent forgets its original instructions. Truncation, filtering, and pagination must be built into the tools themselves.

## The "Keep It Simple" Loop
Anthropic pushes back against the trend of massive graph-based agents (where 10 agents constantly talk to each other). Instead, they recommend:
1.  **Deterministic Pipelines first:** If a task can be solved by a rigid python script passing data to an LLM, use that.
2.  **Basic Agentic Loops second:** One LLM, in a loop, reasoning about available tools, executing them, observing the result, and repeating until the `is_complete` trigger is hit.

## Context Exhaustion & Memory
Performance degrades exponentially as the context window approaches its limits. 
*   **Aggressive Context Trimming:** Anthropic emphasizes strategies to dynamically cull the message history. 
*   **Agentic Memory / The "Source of Truth" Pattern:** Instead of keeping the entire chat transcript alive, reliable systems force the agent to periodically write summaries to an external file (e.g., `NOTES.md` or a JSON state), and then the system clears the chat history and injects only that summary file into the fresh context.

## Verification Gates
Anthropic is critical of "Auto-pilot" workflows. 
*   **Never Pray for Success:** Put verification gates between risky transitions. If the agent writes code, it must not deploy it until a separate evaluation script (or secondary 'Critic' prompt) verifies it. 

## Takeaways for Antigravity
Anthropic validates our **explicit Budget Manager and Token limits**. 
*   **What we are doing right:** The hard budget limit in `OrchestratorAgent.ts` prevents the endless, spiraling loops Anthropic warns about.
*   **What we must change:** We need to implement Anthropic's "Source of Truth" memory. Instead of injecting the massive `decision_log.md` infinitely, we should have a summarization loop that compresses it so the Tier 1 agents don't experience "context exhaustion."
