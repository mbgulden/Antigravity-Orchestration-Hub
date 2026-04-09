# Part 8: The Brittleness Problem (Harrison Chase & Experts)

## Overview
Leading minds like Harrison Chase (LangChain) and Simon Willison frequently discuss the "Trough of Disillusionment" regarding AI agents. They warn that "Agentic Autopilot" (letting an AI loop run indefinitely toward a vague goal) fundamentally does not work in production.

## The Hot Path vs. Background Paths
Chase emphasizes that developers must identify the "Hot Path"—the optimal, successful path an agent *should* take—and hardcode it. 
*   **The Problem with Total Autonomy:** If you tell an agent "Go build a web app," it will drift. The search space is too wide. 
*   **The Solution:** You restrict autonomy. You provide a rigid pipeline (Plan -> Draft -> Test -> Refine). The agent is only allowed autonomy *inside* the narrow box of drafting or refining. It acts dynamically within a deterministic sequence.

## The Danger of Auto-Pilot Loops
Willison notes that giving an agent 10 tools and returning a "while not finished" loop is the easiest way to write a demo, and the hardest way to write a product. Agents inherently degrade over long contexts. If an agent hits an error 3 times in a row, the chat history fills up with failure, and the model is statistically driven to continue failing.

## Takeaways for Antigravity
This points directly to where our architecture is most unstable: the "Nudge System."
*   **What we are doing wrong:** We are constantly injecting Prompts into the CDP when an agent stalls, hoping it breaks out of the loop. This is the definition of "Agentic Autopilot" failing. 
*   **The Expert Solution:** We need to stop injecting conversational nudges. If an agent stalls, the Orchestrator must intercept the state, mathematically determine the failure, clear the agent's context of the "failure history," and restart that specific node on the Hot Path.
