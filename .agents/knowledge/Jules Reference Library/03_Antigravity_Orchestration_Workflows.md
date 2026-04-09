# Maxing out the Ultra Plan

With the Ultra Plan granting **300 Daily Tasks** and **60 Concurrent Executions**, manually assigning issues via the GitHub interface is wildly inefficient. 

To become power users, Antigravity functions as the **Local Apex Dispatcher**, utilizing Jules as a headless compute array. Here are the primary orchestration workflows to implement in the Antigravity Hub.

---

## Workflow 1: The "Shock and Awe" Mass Codebase Migration
When performing a global codebase migration (e.g., migrating from TS classes to functional hooks, or changing database ORMs), doing this locally blocks your IDE and takes hours.

### The Antigravity Procedure:
1. **The Megaprompt**: The user inputs a global refactoring directive into the Antigravity Orchestration Hub Dashboard.
2. **Decomposition**: `SwarmOrchestrator.ts` breaks the refactor down into 60 distinct, non-overlapping directory paths.
3. **Dispatch**: The local Node backend iterates 60 times, dispatching a REST API request to Jules via `https://jules.googleapis.com/v1alpha/sessions`. Each session is pointed to a different directory.
4. **The Concurrent Compute**: 60 isolated Jules VMs spin up in the cloud simultaneously, utilizing 60 instances of the Gemini 3 Pro model.
5. **The Merger**: Within 2 minutes, 60 Pull Requests are generated in GitHub. Antigravity sequentially fetches them, verifies the unit tests, and presents a merged diff GUI for final user review before committing.

> **Result**: What would take a human 2 weeks and a local agent 4 hours is completed in 3 minutes.

---

## Workflow 2: Automated Proactive Triage (Suggested Tasks)
Jules' AI-driven **Suggested Tasks** feature actively searches for technical debt and dormant bugs.

### The Antigravity Procedure:
1. **The Crawler**: Every 12 hours, the Antigravity `SupervisorDaemon` pings the Jules API to fetch `/suggested-tasks`.
2. **The Filter**: The daemon evaluates the suggestions against the `AGENTS.md` Hard Rules. If an optimization aligns with the core architecture, it automatically approves the task.
3. **Execution**: Jules completes the fixes in the background without prompting you.
4. **The Hand-Off**: When you start Antigravity.exe the next morning, `ContextTracker.ts` detects the new PRs, reviews them, and presents a non-intrusive "Proactive Patch Available" pop-up.

---

## Workflow 3: Unattended Scheduled Maintenance
Jules natively supports Scheduled Tasks. Instead of manually scheduling them in the Jules Dashboard, we keep the configuration codified.

### The Antigravity Procedure:
1. Create a `.jules/schedules.yml` file in the repo.
2. Configure **Dependency Auto-Healing**: On Friday nights, Jules runs `npm outdated`, selectively upgrades major versions in isolated environments, runs the test suite, and generates a detailed PR demonstrating success.
3. Configure **Security Linting**: Every day at 3:00 AM, Jules fetches the active branch and runs advanced security scans, submitting a PR for any zero-day vulnerable dependencies discovered.

---

## Workflow 4: The Aggressive Red-Team Penetration Test
By leveraging Jules' isolated VMs, we can inject a highly detailed security audit prompt that effectively treats the agent as an adversarial Red Teamer. Because Jules operates asynchronously, it will spend significant time deeply analyzing the entire repository.

### The "Defensive Security Review" Megaprompt
When assigning a security task to Jules (via Issue or API), pass this standardized prompt template to maximize the depth of the audit:

> You are a senior security engineer and backend architect. Your job is to aggressively audit and stress test my application for real-world vulnerabilities, misconfigurations, and failure points. Do not give generic advice. Be specific, technical, and assume this app will be exposed to malicious users.
> 
> **App overview:**
> - App type: [mobile app / web app / SaaS / marketplace]
> - Tech stack: [React Native / Next.js / Node / Supabase / Firebase / etc]
> - Authentication method: [none / JWT / OAuth / custom]
> - Data stored: [emails / passwords / tokens / payment info / user-generated content]
> - APIs used: [list APIs or “custom backend”]
> - Hosting: [Vercel / AWS / local server / etc]
> 
> **Code or system to analyze:**
> [PASTE CODE, or in Claude, use @(name of file)]
> 
> 1. Identify all possible security vulnerabilities in this system. This includes things like SQL injection, NoSQL injection, exposed API keys or secrets, missing authentication or weak authorization, insecure direct object references, open endpoints, rate limiting issues, improper input validation or sanitization, XSS, CSRF, misconfigured CORS policies, file upload vulnerabilities, and dependency risks. 
> 2. For each vulnerability you find, explain exactly how it could be exploited in a real-world scenario. Show a simple example of an attack such as a request, payload, or method. 
> 3. Rate the severity and explain the business impact like data leaks, account takeovers, revenue loss, or crashes. 
> 4. Evaluate how the system behaves under load. Assume this app suddenly gets 10,000 users in an hour. Identify what breaks, where the bottlenecks are, and what would cause failed requests or downtime. 
> 5. Analyze trust and data risks. Explain what user data is at risk if compromised, whether there are compliance concerns like GDPR or PIPEDA, and whether there are gaps in logging, monitoring, or alerting. 
> 6. Provide a prioritized fix plan. List what should be fixed first, explain exactly how to fix it, and suggest specific tools, libraries, or architectural improvements where relevant.
> 7. Think like an attacker. If you had 24 hours to break this app, explain what you would target first and the fastest way to cause damage or extract value. Be brutally honest. Assume this app will go viral and be targeted immediately. Do not simplify your answer.

### Local Integration
Antigravity can be configured to automatically trigger this prompt against specific PRs generated by junior agents before merging them, using Jules as a Zero-Trust Validator.
