# EXECUTION PROMPT: Phase C1 — The "Hitchhiker's Guide" Pattern

> **Source Blueprint:** [14_Phase_C_Context_Culling_and_Memory_Wipes.md](file:///C:/Users/mbgul/Dropbox/Workshop/Antigravity%20Orchestration%20Hub/.agents/knowledge/research/The%20State%20of%20AI%20Orchestration/14_Phase_C_Context_Culling_and_Memory_Wipes.md) — Section 1: "The Hitchhiker's Guide Pattern"

---

## Objective

You are executing **Phase C1** of the Antigravity Architecture Freeze. The goal is to implement **Dynamic Knowledge Indexing** (The "Hitchhiker's Guide" Pattern) to replace brute-force context stuffing.

**The Problem:** Currently, the system injects massive, 5,000-word markdown documents from the `.agents/knowledge` folder directly into the starting context of a Swarm conversation. This overwhelms the LLM's attention mechanism, burns tokens at an unsustainable rate, and introduces massive noise for tasks that might only touch two lines of code.

**The Solution:** Instead of serving the whole encyclopedia, the Orchestrator will serve the "Index." The agent's system prompt is injected with a concise list of *available paths* and short summaries. We then equip the agent with a formal `read_knowledge_document` tool. The agent MUST explicitly pull snippets of documentation natively via the tool *only if their scope requires it*.

---

## Architectural Context

### The Old Way vs. The New Way

**Old Way (Brute Force):**
```
[SYSTEM PROMPT]
Here is the entire 100TB HDD Rescue Mission knowledge base:
<5,000 words of markdown>
Now, fix the typo in the logger.
```
*Result:* The agent hallucinates storage recovery commands to fix a simple logging typo because the context was flooded with ZFS knowledge.

**New Way (Hitchhiker's Guide):**
```
[SYSTEM PROMPT]
## Knowledge Index
The following architectural guides are available. Use the `read_knowledge_document` tool if you need them:
- `knowledge/infrastructure/10tb_hdd_rescue.md`: SOPs for ZFS pool recovery and degraded drives.
- `knowledge/architecture/logging_standards.md`: Logging formats and syslog targets.

Now, fix the typo in the logger.
```
*Result:* The agent sees the index, realizes it only needs the logging conventions, calls `read_knowledge_document("knowledge/architecture/logging_standards.md")`, retrieves just 50 lines of context, and completes the task efficiently.

---

## What You Must Build

### Step 1: `KnowledgeIndexer.ts` — Building the Map (New File)

Create: **`src/engine/KnowledgeIndexer.ts`**

This class scans the `.agents/knowledge` directory and builds a deterministic schema mapping file paths to short intent blurbs. 

```typescript
export interface KnowledgeEntry {
    relativePath: string;
    description: string;    // Extracted from the first paragraph or frontmatter
    wordCount: number;
}

export interface KnowledgeIndex {
    generatedAt: string;
    entries: KnowledgeEntry[];
}
```

The Indexer should run a fast physical scan and return the strictly formatted `KnowledgeIndex` JSON object.

### Step 2: The `read_knowledge_document` Tool

For headless and local Swarm agents, define a strict function tool that allows the agent to fetch the content.

In the tool registry (or wherever tools are defined for your headless executors):
```json
{
  "name": "read_knowledge_document",
  "description": "Reads a specific architectural blueprint or SOP from the knowledge index. Do not guess paths; only use relative paths exactingly listed in your Knowledge Index.",
  "parameters": {
    "type": "object",
    "properties": {
      "path": {
        "type": "string",
        "description": "The exact relativePath from the Knowledge Index."
      }
    },
    "required": ["path"]
  }
}
```

### Step 3: Refactor Contract Injection

In **`ContractManager.ts`** or wherever the payload is built, stop reading the raw markdown files into the `AgentContract`. 

Instead:
1. Call `KnowledgeIndexer.generateIndex()`.
2. Format the index into a tight string.
3. Inject the *Index* into the enforcement prompt directly under a static `[HITCHHIKER'S GUIDE]` header.

### Step 4: Prompt Engineering for Tool Reliance

Agents naturally want to answer from training data. The prompt must force them to yield to the Hive Mind. Append the following directive to all execution environments:

> **Knowledge Retrieval Protocol:** 
> Do not operate on assumptions regarding architecture, deployment, or infrastructure. Consult the `[HITCHHIKER'S GUIDE]` index above. If your task overlaps with an entry in the index, you MUST fetch the document via `read_knowledge_document` before executing any edits or terminal commands.

---

## Hard Constraints

1. **Freeze Mandate is active.** This is a system optimization. No React UI features or visual dashboards are required beyond logging.
2. **File size limit: < 400 lines per file.** Keep the indexer fast and purely focused on extracting the YAML frontmatter or the first H1/paragraph of `.md` files.
3. **No deep dumps.** Under no circumstances should the Orchestrator read a full markdown file from `.agents/knowledge` directly into a system prompt.
4. **Cache the Index.** The `.agents/knowledge` folder does not change every second. Cache the `KnowledgeIndex` in memory and only rebuild it if the directory modified time explicitly changes, to avoid disk taxation on Swarm bursts.
5. **BudgetManager Support.** Standardize the `read_knowledge_document` tool so that it is properly budgeted and metered if called via an LLM tool-use API.

---

## Verification Plan

1. **Compile clean:** `npm run compile` — zero errors.
2. **Unit test** (`src/test/KnowledgeIndexer.test.ts`):
   - The indexer successfully crawls nested `.md` files.
   - It extracts the first paragraph or description cleanly.
   - It caches successfully and invalidates when a file changes.
3. **Execution Test:**
   - Launch a headless agent.
   - Verify the initial context payload size dropped massively (from ~15k tokens to < 2k).
   - Verify the LLM successfully invokes the `read_knowledge_document` tool to pull data.

---

## Success Criteria

- The multi-thousand token payload bloat is completely eliminated.
- Agent routing relies solely on an internal "Guidebook" showing *what* is available.
- Agents explicitly use the function calling standard (`read_knowledge_document`) to fetch the precise context they need natively via JSON.
- Attention degradation and feature spiderwebbing caused by peripheral knowledge injection is eliminated.
