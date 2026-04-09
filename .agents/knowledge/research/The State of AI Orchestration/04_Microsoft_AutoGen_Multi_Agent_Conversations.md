# Part 4: Microsoft AutoGen & Multi-Agent Conversations

## Overview
Microsoft’s AutoGen framework approaches orchestration by framing all multi-agent interactions as strict, structured "conversations" rather than complex functional pipelines. 

## The Conversational Graph
AutoGen treats agents as individual, highly-prompted entities (e.g., "Software Engineer", "Code Reviewer", "Product Manager") that pass a message payload in a circle until a termination criteria is met.
*   **Role-Play as State:** AutoGen relies heavily on LLMs adopting specific personas. By forcing an agent to stay in character, the framework theoretically scopes the agent's behavior and prevents hallucination.
*   **Graph Orchestration:** It allows for highly customized message flows (e.g., Star network, Hierarchical network). In a hierarchical network, a "Group Chat Manager" agent reads the last message, decides who should speak next, passes the mic, and collects the response.

## The Flaws of the Group Chat
While AutoGen is visually impressive on small demos, industry usage has highlighted massive scaling problems with pure conversational orchestration:
1.   **The "Agreement Loop":** Two agents will often agree with each other infinitely ("Looks great to me!" -> "Thanks!" -> "You're welcome!") burning budget and stalling execution unless hard, regex-based termination rules are enforced.
2.   **Massive Token Burn:** Because the "Manager" has to read the entire conversation history to decide who speaks next, token cost scales linearly with every turn.

## Takeaways for Antigravity
AutoGen proves that **pure conversational routing is dangerous for production**. 
*   **What we are doing right:** The `SwarmOrchestrator` explicitly avoids conversational chatter. We enforce hard "Action Yields" rather than letting agents talk to each other directly.
*   **What we must change:** AutoGen's prompt-engineering personas are useful. We should clearly differentiate our `JulesExecutor` from the `Supervisor Daemon` by ensuring their system prompts explicitly deny them the ability to "chat" and require them to route commands.
