# Report 5: Evaluating the Best "Brain" for the AI Orchestrator

## The Core Question
You're paying $250/month for Google AI Ultra, which gives you unlimited Antigravity IDE access (Gemini 3.1 Pro in the sidebar) but **zero** Gemini API CLI credits. The Orchestrator needs its own brain. What's the most cost-effective, highest-quality brain you can deploy?

---

## Option 1: Self-Hosted Local Model on Your 96GB VRAM Server (RECOMMENDED)

Your sovereign cluster has 96GB of VRAM across 4x RTX 3090s. This is more than enough to run frontier-class open-weight models.

### Top Recommendations for the Orchestrator Role

| Model | Parameters | Quantization | VRAM Required | Context Window | Strength |
|:---|:---|:---|:---|:---|:---|
| **Qwen3-Coder-32B** | 32B Dense | Q8 (full quality) | ~36 GB | 128K | Pure coding, fastest inference, extremely capable |
| **DeepSeek-V3.2** | MoE (~600B total, ~37B active) | Q4 | ~40-60 GB | 164K | Best reasoning/planning, ideal for orchestration decomposition |
| **Llama 4 Scout** | 109B | Q4 | ~60 GB | 10M tokens | Massive context — can ingest entire repos without RAG |
| **Qwen3-Coder-480B** | MoE | Q4 | ~80-96 GB | 256K | Frontier coding, but pushes VRAM limits |
| **Kimi-K2.5** | MoE | Q4 | ~50 GB | 128K | Best at tool use and agentic planning |

### The Winning Strategy: **Dual-Model Router**
Run **two** models simultaneously on your 96GB array:
1. **Qwen3-Coder-32B (Q8)** at ~36 GB — the "Fast Brain" for routine orchestration tasks (summarizing status, formatting tickets, quick decisions).
2. **DeepSeek-V3.2 (Q4)** at ~50 GB — the "Deep Brain" for complex architectural reasoning (megaprompt decomposition, scope pivots, conflict resolution).

Your Supervisor Daemon routes requests based on complexity. Simple status checks go to Qwen (fast, cheap). Complex planning goes to DeepSeek (slower, smarter).

### Deployment Stack
- **Inference Engine**: `vLLM` (production-grade, supports concurrent requests, OpenAI-compatible API)
- **Alternative**: `Ollama` (simpler setup, great for testing)
- **Integration**: Both expose OpenAI-compatible endpoints (`/v1/chat/completions`), so your `SwarmPlanner.ts` can be trivially modified to point at `http://your-server:8000/v1/` instead of the Gemini API

### Monthly Cost: **$0** (electricity only, estimated ~$15-30/month power draw)

---

## Option 2: Cloud API Services

If you want cloud-grade intelligence without managing GPU hardware:

### Pricing Comparison (April 2026, per 1M tokens)

| Provider | Model | Input | Output | Best For |
|:---|:---|:---|:---|:---|
| **Google** | Gemini 3.1 Flash-Lite | $0.10 | $0.40 | High-volume routing, cheap status checks |
| **Google** | Gemini 3.1 Flash | $0.50 | $3.00 | Fast orchestration, summaries |
| **Google** | Gemini 3.1 Pro | $1.25-$4.00 | $5.00-$18.00 | Complex reasoning (but you lack API credits) |
| **OpenAI** | GPT-4.1 Nano | $0.10 | $0.40 | Cheapest cloud option for routing |
| **OpenAI** | GPT-5.4 | $2.50 | $15.00 | Strong reasoning, broad knowledge |
| **Anthropic** | Claude Haiku 4.5 | $1.00 | $5.00 | Fast, high quality, great for code |
| **Anthropic** | Claude Sonnet 4.6 | $3.00 | $15.00 | Excellent coding, great balance |
| **Anthropic** | Claude Opus 4.6 | $5.00-$15.00 | $25.00-$75.00 | Maximum intelligence, expensive |

### Estimated Monthly Cost for Daily Orchestrator Use
Assuming you chat with the Orchestrator ~4 hours/day, generating roughly:
- **Input**: ~2M tokens/day (your prompts, status reports, context)
- **Output**: ~500K tokens/day (orchestrator responses, tickets, plans)

| Tier | Monthly Input Cost | Monthly Output Cost | **Total/Month** |
|:---|:---|:---|:---|
| Budget (Flash-Lite/Nano) | $6.00 | $6.00 | **~$12/month** |
| Mid-Tier (Flash/Haiku) | $30.00 | $45.00 | **~$75/month** |
| Premium (Pro/Sonnet) | $120.00 | $225.00 | **~$345/month** |
| Ultra (Opus/GPT-5.4) | $300.00+ | $1,125.00+ | **~$1,400+/month** |

### Cost Optimization Strategies
1. **Prompt Caching**: All providers offer 50-90% input discounts for repeated system prompts. Your Orchestrator's system prompt is static — cache it.
2. **Batch API**: For non-urgent tasks (nightly reports, backlog grooming), use Batch APIs at 50% discount.
3. **Model Routing**: Use Flash-Lite for 80% of requests (status checks, simple routing). Only escalate to Pro for complex decomposition.

---

## Option 3: Hybrid Strategy (BEST VALUE)

Combine self-hosted and cloud:
1. **Self-Hosted Qwen3-32B**: Handles 90% of orchestrator tasks (routing, status, summaries, ticket formatting) — **$0/month**.
2. **Cloud Gemini 3.1 Flash** (via API): Handles the 10% of tasks requiring internet knowledge or capabilities your local model lacks — **~$8-15/month**.
3. **Antigravity IDE (your $250 subscription)**: Handles ALL execution work (coding, file edits, terminal commands) — already paid for.
4. **Jules (GitHub)**: Handles PR reviews and remote cloud execution — included with GitHub.

### Total Estimated Monthly Budget: **$250 (existing) + $15 (power) + $12 (Flash API fallback) = ~$277/month**

---

## Final Recommendation

| Role | Model | Location | Cost |
|:---|:---|:---|:---|
| **Orchestrator (Fast)** | Qwen3-Coder-32B | Self-hosted (96GB VRAM) | $0 |
| **Orchestrator (Deep Think)** | DeepSeek-V3.2 | Self-hosted (96GB VRAM) | $0 |
| **Orchestrator Fallback** | Gemini 3.1 Flash-Lite API | Google Cloud | ~$12/mo |
| **Code Executor** | Gemini 3.1 Pro | Antigravity IDE (subscription) | $250/mo (existing) |
| **Code Reviewer** | Claude/Gemini | Jules (GitHub) | Free tier / included |

**You are already spending $250/month. By leveraging your GPU server, you can add a world-class Orchestrator brain for essentially $0 additional cost.**
