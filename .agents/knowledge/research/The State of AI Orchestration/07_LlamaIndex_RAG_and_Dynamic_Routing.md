# Part 7: LlamaIndex, RAG, and Dynamic Routing

## Overview
LlamaIndex initially focused purely on data ingestion (RAG). However, the industry quickly learned that blindly stuffing entire documents into an LLM prompt degrades performance severely. LlamaIndex evolved into an agentic framework centered around **Dynamic Context Retrieval**.

## Context as an Action, Not a Prerequisite
Instead of fetching all context *before* the agent starts (Static RAG), LlamaIndex equips the agent with "Index Tools". The agent starts with zero context. It is forced to formulate a hypothesis, query the vector database for a specific chunk of context, inject that slice into its prompt, and continue. 

## The Query Router 
For complex orchestration, LlamaIndex utilizes an explicit Router Agent.
When a user asks a question, the Router calculates the topological location of the required knowledge. If the task is code-based, it routes the payload to the AST (Abstract Syntax Tree) Index. If the task is documentation, it routes to a semantic text index.

## Takeaways for Antigravity
Antigravity is currently relying entirely on blunt-force Context Injection (feeding everything into `.md` files). 
*   **What we are doing wrong:** Shoving `AGENTS.md` and 30 files into a context window for every request scales terribly and degrades reasoning (as Anthropic warned). 
*   **What we must change:** We must shift to Dynamic Context. The agents should not have the `AGENTS.md` injected blindly; they should have a tool that allows them to *query* the `AGENTS.md` for specific boundaries when required.
