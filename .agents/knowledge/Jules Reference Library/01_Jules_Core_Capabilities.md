# Jules Core Capabilities

## Platform Overview
Jules is Google's asynchronous, autonomous AI coding agent designed for seamless GitHub integration. Unlike standard IDE copilots that type into your local editor window, Jules operates entirely as a **Headless Cloud Worker**.

### The Virtual Machine Model
When assigned a task, Jules spins up an isolated, secure Google Cloud virtual machine.
1. **Clones the Repository**: It retrieves the latest commit of the targeted branch.
2. **Environment Setup**: Executes any designated environment boot scripts to install dependencies (e.g., `npm install`).
3. **Execution**: Analyzes the codebase, modifies files, and writes tests.
4. **Delivery**: Jules creates a Pull Request (PR) containing the diffs for human (or Antigravity) review.

> [!TIP]
> This isolation is an orchestration superpower! It means Jules never accidentally mutates your local IDE state, modifies live databases, or breaks the master branch un-reviewed.

---

## The Ultra Plan Limits
To orchestrate Jules effectively, Antigravity must be aware of the "Ultra Plan" physical limitations.

| Metric | Limit | Optimization Strategy |
|--------|-------|-----------------------|
| **Daily Tasks** | 300 (rolling 24 hrs) | Reserve for heavy architectural refactors; use local inference for trivial jobs. |
| **Concurrency** | 60 Simultaneous | Dispatch 60 agents in parallel via the API to resolve massive monolith migrations instantly. |
| **Models** | Gemini 3 Pro (Prioritized) | Maximum reasoning intelligence, optimal for Zero-Trust validation and dense logic. |

---

## Jules Operation Modes

### 1. Issue Assignment (GitHub Native)
You can directly assign GitHub Issues to Jules simply by tagging the issue with the `jules` label, or by mentioning it. Once invoked, Jules autonomously generates a plan, writes the code, and submits a PR linking back to the issue.

### 2. Scheduled Tasks
Jules can be configured to execute recurring work via **Scheduled Tasks**.
- **Ideal For**: Regular dependency updates, weekly code-linting sweeps, or security audits.
- **Orchestration Value**: Offloads routine maintenance so the local Antigravity Swarm can focus on immediate user feature requests.

### 3. Suggested Tasks
Jules proactively analyzes your repository state and suggests optimizations, refactors, and bug fixes even before you ask for them. Allowing Antigravity to harvest these "Suggested Tasks" via the API creates a self-healing codebase loop.

---

## Error Handling & Retries
Jules features native resilience:
- If a build script fails inside the VM, Jules intercepts the error logs and attempts to self-correct the code.
- If it cannot resolve the issue after a certain number of retries, it gracefully yields and halts, awaiting human feedback in the PR comments.

> [!WARNING]
> Do NOT allow automated systems to blind-merge Jules PRs. The architecture mandates an explicit PR review phase to prevent hallucinations from polluting the `master` branch. Antigravity can review the PR, but should require a final sign-off.
