# Report 6: OpenClaw Integration & Google TOS Risk Assessment

## Part 1: Will Google Ban You?

### The Honest Risk Assessment

**What Antigravity Hub Does (Technically)**:
- Uses Chrome DevTools Protocol (CDP) to connect to Antigravity.exe's internal Chromium renderer
- Injects JavaScript into the webview to click buttons, inject prompts, and observe DOM mutations
- Automates the "Accept" and "Run" approval workflow that normally requires human clicks

**Google's Stance (Based on TOS Research)**:
1. **CDP itself is NOT banned**. It is a standard Chromium debugging interface used by Playwright, Puppeteer, and every major testing framework.
2. **Gemini Code Assist supports "Agent Mode"** and is designed for automated multi-step workflows. Google explicitly markets agentic use.
3. **The risk zone**: Google monitors for "non-human behavior" that bypasses usage limits or scrapes content at scale. Their enforcement uses AI-driven behavioral analysis.

### Risk Rating: **LOW-MEDIUM**

| Factor | Risk Level | Reasoning |
|:---|:---|:---|
| CDP connection to local Antigravity.exe | **Very Low** | This is your own machine, your own browser process. CDP is a standard dev tool. |
| Auto-clicking "Accept" buttons | **Low** | You are automating YOUR OWN approval workflow. Google's agent mode does the same thing. |
| Injecting prompts via CDP | **Low-Medium** | This mimics human typing. As long as you're not exceeding rate limits, it's indistinguishable from normal use. |
| Scraping conversation data via MutationObserver | **Medium** | This reads DOM content from Google's UI. If done at extremely high frequency, it *could* trigger anti-abuse flags. |
| Bypassing usage quotas or rate limits | **HIGH** | If the automation allows you to use MORE of the service than your subscription permits, this is a clear TOS violation. |

### Mitigation Strategies
1. **Respect natural pacing**: The polling engine already uses jitter (`pollInterval * (Math.random() * 0.3 - 0.15)`). This prevents robotic timing patterns.
2. **Stay within your subscription tier**: You're paying $250/month for AI Ultra. Use it within its intended capacity. Don't use automation to bypass rate limits.
3. **User-initiated workflows**: Every automated action traces back to a human command (clicking "Dispatch" on the dashboard, or the Orchestrator decomposing a user-provided megaprompt). This maintains "Human in the Loop" (HiTL).

### What If They Patch It?
- **Likelihood**: Low in the short term. Antigravity.exe's CDP port is a core debugging feature that thousands of extensions rely on.
- **If they restrict CDP**: They would break Playwright, Puppeteer, and every Antigravity.exe extension that uses webview messaging. This is extremely unlikely.
- **If they add anti-automation to the sidebar**: The `auto_accept.ts` payload targets generic CSS selectors (`button`, `textarea`, ARIA labels). If Google changes their class names, you would need to update the selectors — typically a 30-minute patch.
- **Nuclear option**: If Google locks down the sidebar entirely, you pivot to OpenClaw + local models, which is entirely under your control.

---

## Part 2: OpenClaw Integration Architecture

### What Is OpenClaw?
OpenClaw is an open-source, self-hosted AI "operating system" using a **hub-and-spoke architecture**:
- **Gateway**: A local control plane managing sessions, channel routing, tool dispatch
- **Agent Runtime**: Handles reasoning and execution
- **Extensibility**: Plugin/skill system for tools, messaging platforms, and LLM providers

It is **model-agnostic** — you can connect it to your self-hosted Qwen3/DeepSeek or any cloud API.

### Where Should OpenClaw Live?
For your "always-on phone access" requirement, there are two viable architectures:

#### Architecture A: Same Server as Webtop (Recommended)
```
┌─────────────────────────────────────────────────┐
│              Your 96GB VRAM Server              │
│                                                 │
│  ┌──────────────┐  ┌──────────────────────────┐ │
│  │   Ollama /   │  │      Docker Webtop       │ │
│  │    vLLM      │  │  ┌────────────────────┐  │ │
│  │  (Qwen3-32B) │  │  │  Antigravity IDE   │  │ │
│  │  (DeepSeek)  │  │  │  (full Antigravity.exe)    │  │ │
│  └──────┬───────┘  │  └────────┬───────────┘  │ │
│         │          │           │               │ │
│  ┌──────┴──────────┴───────────┴─────────────┐ │ │
│  │           OpenClaw Gateway                │ │ │
│  │  - Orchestrator Agent Runtime             │ │ │
│  │  - REST API on port 8080                  │ │ │
│  │  - Connects to Ollama (localhost:11434)   │ │ │
│  │  - Connects to Antigravity CDP (port 9000)│ │ │
│  └───────────────────────────────────────────┘ │ │
│         │                                       │
│  ┌──────┴───────────┐                           │
│  │  Tailscale Funnel│                           │
│  │  (phone access)  │                           │
│  └──────────────────┘                           │
└─────────────────────────────────────────────────┘
```

**Benefits**: Zero network latency between OpenClaw ↔ local models ↔ Antigravity IDE. Everything communicates over `localhost`. Tailscale Funnel exposes only the OpenClaw Gateway to your phone.

#### Architecture B: Separate Server (Distributed)
OpenClaw runs on a lightweight VM/container and connects to the GPU server and Antigravity IDE over your Tailscale mesh network. This adds ~5-10ms latency but allows independent scaling.

### Integration Flow: OpenClaw → Antigravity

```
You (Phone) → OpenClaw Gateway → Orchestrator Agent (local LLM)
                                        │
                                        ├── "This is a coding task"
                                        │   └── CDP inject prompt into Antigravity IDE
                                        │
                                        ├── "This needs code review"
                                        │   └── Jules CLI → GitHub PR
                                        │
                                        └── "This is a planning task"
                                            └── Store in .gemini/antigravity/brain/
                                                (SyncEngine picks it up)
```

### Would You Use Local Models and Defer to Antigravity/Jules for Execution?

**Yes, exactly.** This is the correct tiered architecture:

| Tier | Actor | Role | Intelligence Source |
|:---|:---|:---|:---|
| **Tier 0: Human** | You (phone/desktop) | Vision, priorities, pivots | Your brain |
| **Tier 1: Orchestrator** | OpenClaw + Local Qwen3/DeepSeek | Planning, decomposition, routing, monitoring | Self-hosted (free) |
| **Tier 2: Executor** | Antigravity IDE (Gemini 3.1 Pro) | Code writing, file edits, terminal commands | Google AI Ultra ($250/mo) |
| **Tier 3: Reviewer** | Jules (GitHub) | PR reviews, corrections, quality gates | GitHub (free/included) |

The local Orchestrator creates the "plan." Antigravity executes the plan. Jules reviews the output. You approve from your phone.
