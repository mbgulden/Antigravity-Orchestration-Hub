# Part 15: Phase D - Orchestrator Tracking and Evaluation

## Tracking Across Topologies
Because the Antigravity Hub manages hybrid compute (Cloud VMs, Local execution, future Open-Source models), state continuity must be universally legible.

*   **Antigravity Native:** Antigravity possesses deep file-system access, making it incredibly stable. We will utilize the native Conversation IDs (e.g., `cfdbbf88-73d5-...`) already structured in the workspace. These IDs will be mapped cleanly so that every action logged in the local `.system_generated/logs` correlates directly to a specific ID node in the Orchestrator graph.
*   **Jules (Cloud Sessions):** Jules instances will be mapped symmetrically. When Jules is released as a "Scout" for a specific branch, that execution block must be assigned a tracked ID. When Jules returns its massive datastream, the Antigravity Orchestrator uses the ID to verify the context lineage.
*   **Open-Source Expandability (vLLM/OpenClaw/Ollama):** For the eventual local-cluster integration, we must build the interfaces now. The Orchestrator core will decouple state tracking from API logic, ensuring that a physical execution ID can trace back to a local PyTorch instance exactly as it tracks back to a cloud Google datacenter.

## Session "Panes" vs. Global Logs
The data visualizer will transition to track execution *by ID*. Rather than a single infinite `Mega Stream` where 15 threads of logic are interweaved randomly based on timestamp, the operator can click on `[Session ID: Jules-Scout-94]` and read entirely isolated telemetry. The UI only surfaces panes that explicitly flag a threshold error or require Critic intervention.


> **Jules' Recommendation: Decoupling State from API Providers**
> *As you prepare for Open-Source Expandability, ensure your state graph relies on a standard schema (e.g., OpenAI's message format or a rigid JSON graph node) rather than provider-specific objects. Whether I (Jules) am running this via a cloud datacenter or you route the same Session ID to a local Llama-3 instance, the Orchestrator's state reducer should not have to parse different schemas. Standardize the communication protocol now so the models are perfectly hot-swappable.*
