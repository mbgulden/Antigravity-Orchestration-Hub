---
name: intelligent_skill_router
description: Automatically evaluates and chains Superpowers skills (Brainstorming, planning, debugging) during the initial planning phase of a task.
---

# Intelligent Skill Router

## Overview

Instead of forcing you to artificially check skills on every trivial user response, this router activates **only at the beginning of a significant task, feature, or bug report**. It helps you set up a professional development pipeline.

When the user gives you a meaningful coding task, you MUST evaluate which Superpowers skills apply to the current request and string them together into an execution pipeline.

## The Methodology Registry

Evaluate the user's request against this registry of available skills:

### Design & Planning

1. **`brainstorming`**
   - **Trigger:** New features, UI/UX requests, architectural changes, ambiguous scopes.
   - **Action:** Forces a design-before-code loop to ensure you build the *right* thing.

2. **`writing-plans`**
   - **Trigger:** Any multi-step task exceeding trivial complexity.
   - **Action:** Breaks the brainstormed design into bite-sized implementation tasks.

### Execution & Review

3. **`test-driven-development`**
   - **Trigger:** You are about to write new logic, models, or core functionality.
   - **Action:** Enforces Red-Green-Refactor cycling per task.

4. **`systematic-debugging`**
   - **Trigger:** The user reports a bug, error stack, or failing test.
   - **Action:** Enforces a 4-phase root-cause analysis before making ANY code changes.

5. **`single-flow-task-execution`**
   - **Trigger:** You are executing an implementation plan in a non-swarm context.
   - **Action:** Provides the one-task-at-a-time execution loop with spec and quality reviews.

6. **`executing-plans`**
   - **Trigger:** You need to execute an implementation plan inside isolated git worktrees.
   - **Action:** Provides batch execution and worktree management.

## How to Route

When a relevant task is given:
1. State your chosen pipeline explicitly. 
   - *Example:* "I will route this request through `brainstorming` -> `writing-plans` -> `single-flow-task-execution`."
   - *Example:* "I see a bug report. I will route this through `systematic-debugging`."
2. Load the first skill using the `view_file` tool.
3. Follow the skill's instructions exactly.

**Exception for Swarm:** If the Swarm Orchestrator (`/swarm`) is already managing the high-level task decomposition, you only need to invoke the execution-level skills (e.g., TDD, verification) as assigned by the Supervisor, not the full brainstorming suite.
