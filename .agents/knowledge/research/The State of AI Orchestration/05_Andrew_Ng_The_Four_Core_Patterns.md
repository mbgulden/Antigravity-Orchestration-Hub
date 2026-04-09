# Part 5: Andrew Ng & The Four Core Agentic Patterns

## Overview
Andrew Ng, head of AI Fund, has codified the "Agentic Workflow" into four foundational design patterns. His thesis is simple: the transition from "One-Shot" LLM prompting to these four iterative patterns represents the actual leap to Artificial Agency.

## The Four Patterns

### 1. Reflection
The agent critiques its own work. Instead of blindly accepting its first output, the agent is forced to step back, read what it generated, and grade it against the requirements. If it fails, it generates a new attempt. 

### 2. Tool Use
Equipping the agent with the ability to execute non-deterministic external calls (calculators, web browsers, shells). This allows the agent to fetch ground-truth, rather than relying on its parametric memory which is prone to hallucination.

### 3. Planning
Breaking down a monolithic task into a rigid sequence of ordered sub-tasks. The agent generates a step-by-step checklist *before* executing the first action, giving the orchestration framework a map to follow.

### 4. Multi-Agent Collaboration
Assigning specific personas to distinct nodes that work in tandem (e.g., a "Coder" agent passes its code to a "Tester" agent before it passes it back). 

## Takeaways for Antigravity
Ng's four patterns are the exact benchmark we should measure the Antigravity Hub against.
*   **What we possess:** We have robust **Tool Use** (the Native local backdoor execution) and proto-**Multi-Agent Collaboration** (Jules in the cloud vs Antigravity local). 
*   **What we must refine (Prompt-Structured Planning):** Both Antigravity and Jules natively excel at planning (they will generate extensive implementation plans before acting). However, this capability must be formally integrated into our prompt structures and overarching strategy. If the scope is left open-ended, Jules lacks constraints and will rapidly write 10,000 lines of code without a deterministic path to test it. We must enforce strict API boundaries that bound Jules' planning scope.
