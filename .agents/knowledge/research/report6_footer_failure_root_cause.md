# Report 6: Footer Failure Root Cause Analysis

**Date:** 2026-04-08  
**Version Analyzed:** v1.1.57 (broken) vs v1.1.55 (working)  
**Symptom:** Antigravity Orchestration Hub footer status bar items do not appear after installing the v1.1.57 VSIX.

---

## Executive Summary

The footer bar fails to load because **the extension's `activate()` function crashes at startup** due to a **missing `tiktoken` WASM binary** in the production VSIX package. The `tiktoken` library requires a `tiktoken_bg.wasm` file at runtime (5.5 MB), which was bundled by esbuild into the JS but expects the WASM companion file on disk via `node_modules/tiktoken/tiktoken_bg.wasm`. The v1.1.57 VSIX **excludes the entire `node_modules/` directory** (67 files, 3.6 MB total), while the working v1.1.55 VSIX **includes it** (285 files, 34.2 MB total).

When `ContextTracker` (line 67 of `ContextTracker.ts`) calls `get_encoding("cl100k_base")` from tiktoken, it attempts to load the WASM binary from a path relative to `node_modules`. Since `node_modules` is absent in the VSIX, this throws an uncaught error. Although the error is wrapped in a `try/catch`, the cascading initialization failure in the `activate()` function prevents the `StatusBar` constructor from completing — and the footer never appears.

---

## Root Cause #1: VSIX Package Size Regression (CRITICAL)

### Evidence

| Metric | v1.1.55 (working) | v1.1.57 (broken) | Delta |
|---|---|---|---|
| **VSIX Size** | 14.9 MB | 2.6 MB | **-82%** |
| **File Count** | 285 files | 67 files | **-76%** |
| **node_modules present** | ✅ Yes | ❌ No | **MISSING** |
| **tiktoken_bg.wasm** | ✅ 5.5 MB | ❌ Absent | **MISSING** |
| **tiktoken encoders** | ✅ All present | ❌ Absent | **MISSING** |

### Cause

The `.vscodeignore` file does NOT explicitly exclude `node_modules/`:

```
# .vscodeignore (current)
.vscode/**
src/**
**/*.ts
**/*.map
...
```

However, `vsce package` applies **default exclusions** that are not visible in `.vscodeignore`. When the `package.json` `scripts.vscode:prepublish` was changed to `echo 'Bypassed prepublish'`, the pre-publish hook no longer runs, and `vsce` may have changed its default bundling behavior between runs. The most likely cause is that **a clean `npm install` was not run before packaging**, or that `node_modules` was in a dirty state where `vsce` decided to exclude it.

Additionally, the `.gitignore` includes `node_modules/` — and `vsce` respects `.gitignore` by default. This means `node_modules/` is **always excluded** from the VSIX unless the `.vscodeignore` explicitly includes it with a negation pattern like `!node_modules/**`.

### Impact

Without `node_modules/tiktoken/tiktoken_bg.wasm`, the `ContextTracker` constructor crashes. Without `node_modules/tiktoken/encoders/cl100k_base.*`, the encoding lookup fails. Although `ws` is bundled by esbuild into `extension.js`, tiktoken's WASM binary **cannot be bundled by esbuild** as it's loaded dynamically at runtime.

---

## Root Cause #2: Tiktoken WASM Runtime Dependency (CRITICAL)

### Code Path

```
extension.ts:50 → new ContextTracker(stateManager)
  ↓
ContextTracker.ts:67 → this._tokenizer = get_encoding("cl100k_base")
  ↓
tiktoken/index.js → loads tiktoken_bg.wasm via fs.readFileSync(__dirname + '/tiktoken_bg.wasm')
  ↓
ERROR: ENOENT (file not found) — node_modules not present in VSIX
```

### Why This Kills The Footer

The `ContextTracker` constructor is called at line 50 of `extension.ts`:
```typescript
const contextTracker = new ContextTracker(stateManager);
```

Inside the constructor (`ContextTracker.ts:65-70`):
```typescript
try {
    this._tokenizer = get_encoding("cl100k_base");
} catch (e) {
    console.error('[ContextTracker] Failed to initialize tiktoken:', e);
}
```

The `try/catch` IS present, so `_tokenizer` becomes `null` and is handled downstream. **However**, the real problem is likely that the WASM loading in tiktoken performs **synchronous file I/O** which can throw in a way that crashes the entire module initialization, OR that later code paths that depend on tiktoken's side-effects fail silently.

**More critically:** if esbuild bundles tiktoken's JS code but the WASM file is missing, the bundled code may crash during module evaluation (top-level), which happens BEFORE `activate()` even starts. This would prevent the entire extension from loading.

### Resolution

Either:
1. **Bundle tiktoken WASM into the VSIX** by adding `!node_modules/tiktoken/**` to `.vscodeignore`
2. **OR** make tiktoken an `external` in esbuild config and ship `node_modules/tiktoken/` alongside the bundle
3. **OR** replace tiktoken with a pure-JS token estimator (e.g., `Math.ceil(text.length / 4)`) to eliminate the WASM dependency entirely

---

## Root Cause #3: Production Console Drop (MODERATE)

### Issue

The esbuild config (`esbuild.config.mjs:34`) drops all `console.*` calls in production:

```javascript
drop: production ? ['console'] : [],
```

This means ALL diagnostic logging (including `console.error`) is silently stripped from the production bundle. When the extension fails to activate, **there are zero error messages** in the Extension Host output. The developer cannot see WHY the extension crashed.

### Impact

This makes debugging production failures nearly impossible. The tiktoken WASM crash would produce zero output.

### Resolution

Change to drop only non-critical console methods:
```javascript
drop: production ? ['debugger'] : [],
// OR keep console.error and console.warn
```

---

## Root Cause #4: Synchronous Activation Blocking (MODERATE)

### Issue

The `activate()` function performs many synchronous operations before returning:

```typescript
// Line 50-53: All constructors run synchronously
const contextTracker = new ContextTracker(stateManager);  // ← tiktoken WASM crash here
const syncEngine = new SyncEngine(context);
const cdpHandler = new CDPHandler();
```

If `ContextTracker`'s constructor throws (due to tiktoken), the rest of `activate()` never executes. This means:
- `StatusBar` is never created (line 56)
- No status bar items appear
- No commands are registered
- No subscriptions are pushed

### Resolution

Wrap critical constructors in try/catch blocks, or defer tiktoken initialization:
```typescript
let contextTracker: ContextTracker;
try {
    contextTracker = new ContextTracker(stateManager);
} catch (e) {
    console.error('[Extension] ContextTracker failed to initialize:', e);
    contextTracker = new ContextTracker(stateManager, { disableTiktoken: true });
}
```

---

## Root Cause #5: SupervisorDaemonManager Immediate Spawn (LOW)

### Issue

`SupervisorDaemonManager.start()` (line 228 of `extension.ts`) immediately spawns two child processes:
1. A Python daemon from `.agents/skills/swarm_orchestrator/supervisor_daemon.py`
2. A React dashboard via `npm run dev` in `commander-dashboard/`

If either of these fails noisily (e.g., Python not installed, missing dependencies), it can produce confusing error toasts that mask the real activation failure.

### Impact

Low — these spawn asynchronously and would not block `activate()`. However, if the daemon crashes and triggers the resuscitation loop (`setTimeout(() => this.spawnPythonDaemon(), 3000)`), it creates an infinite respawn loop of error messages.

---

## Root Cause #6: Command Registration Mismatch (LOW)

### Issue

The `package.json` declares 8 commands in `contributes.commands`, but `extension.ts` registers 12 commands:

| package.json | extension.ts | Notes |
|---|---|---|
| `auto-continue.toggle` | ✅ | Match |
| `auto-continue.settings` | ✅ | Match |
| `auto-continue.dashboard` | ✅ | Match |
| `auto-continue.forceSync` | ✅ | Match |
| `auto-continue.swarm.spawnDelegates` | ✅ | Match |
| `auto-continue.enableCDP` | ✅ | Match |
| `auto-continue.swarm.createShortcut` | ✅ | Match |
| `auto-continue.ram.flush` | ✅ | Match |
| — | `auto-continue.syncAllowListNative` | **Not in package.json** |
| — | `auto-continue.openOrchestrationHub` | **Not in package.json** |
| — | `auto-continue.verifyNativePatches` | **Not in package.json** |
| — | `auto-continue.swarm.dispatchHeadless` | **Not in package.json** |

### Impact

Low — VS Code does not prevent registration of commands not declared in `package.json`. However, these commands won't appear in the Command Palette (`Ctrl+Shift+P`) and cannot be directly invoked by the user. This is benign since they are internal API commands.

---

## Root Cause #7: `DashboardWebview` Static Reference Pattern (LOW)

### Issue

`HeadlessExecutor.ts:18` and `JulesExecutor.ts:16` reference `DashboardWebview.currentPanel` statically:

```typescript
const panel = DashboardWebview.currentPanel?.getWebview();
```

`DashboardWebview.ts` is a 26KB file (650+ lines) that exposes a `static currentPanel`. If the webview panel is never created, `currentPanel` is `undefined` and the optional chaining handles it safely. However, when `DashboardWebview.ts` is loaded by esbuild's bundler, its top-level code runs during module initialization. If it contains any problematic imports or side effects, it could contribute to activation failure.

### Impact

Low — this is unlikely to cause the footer failure, but the 26KB file should be audited for top-level side effects.

---

## File Inventory

### Source Files (42 total)

| Directory | Files | Key Modules |
|---|---|---|
| `src/` | 1 | `extension.ts` (421 lines — **violates 400-line rule**) |
| `src/engine/` | 21 + 1 dir | PollingEngine, CDPHandler, ContextTracker, HandoffProtocol, SyncEngine, SystemOptimizer, Watchdog, BudgetManager, SwarmOrchestrator, etc. |
| `src/engine/inject/` | 1 + 1 dir | `auto_accept.ts` (290 lines) |
| `src/ui/` | 3 | StatusBar, DashboardWebview, SwarmWebview |
| `src/state/` | 1 | StateManager |
| `src/commands/` | 9 | Toggle, Settings, Dashboard, ForceSync, SpawnSwarm, EnableCDP, CreateShortcut, RAMFlush, SyncAllowList |
| `src/boltons/` | 4 + 1 dir | BoltOnRegistry, ExternalBoltOnAdapter, types, IAgentBoltOn |
| `src/boltons/impl/` | 3 | FileReaderWriterBoltOn, UnitTestingBoltOn, test |
| `src/security/` | 3 | BanList, ZeroTrustValidator, test |
| `src/utils/` | 1 | tos.ts |
| `src/webview/` | 1 | DashboardApp.tsx |
| `src/test/` | 1 | SyncEngine.test.ts |

### Build Output Files

| File | Size | Purpose |
|---|---|---|
| `dist/extension.js` | 179 KB | Main extension bundle |
| `dist/webview/DashboardApp.js` | 195 KB | React webview bundle |
| `dist/src/engine/inject/auto_accept.js` | 33 KB | CDP injection script |

### Large Files Over 280 Lines (Rule Violations)

| File | Lines | Size |
|---|---|---|
| `src/extension.ts` | 421 | 18.5 KB |
| `src/engine/ContextTracker.ts` | 395 | 15.9 KB |
| `src/engine/CDPHandler.ts` | 374 | 15.9 KB |
| `src/engine/LineageManager.ts` | 301 | 11.8 KB |
| `src/engine/SyncEngine.ts` | 292 | 11.3 KB |
| `src/engine/HandoffProtocol.ts` | 292 | 14.0 KB |
| `src/engine/inject/auto_accept.ts` | 290 | 11.6 KB |

---

## Resolution Priority Matrix

| Priority | Issue | Fix | Complexity |
|---|---|---|---|
| **P0** | Missing node_modules in VSIX (tiktoken WASM) | Fix `.vscodeignore` OR externalize tiktoken in esbuild | Low |
| **P0** | Extension crashes silently on activate | Add defensive wrappers in `activate()` | Low |
| **P1** | Console.* stripped in production | Remove `drop: ['console']` or keep error/warn | Trivial |
| **P2** | extension.ts exceeds 400-line limit | Refactor activation into separate modules | Medium |
| **P3** | Undeclared commands in package.json | Add 4 missing command declarations | Trivial |
| **P3** | SupervisorDaemonManager infinite respawn | Add max retry counter | Low |

---

## Recommended Fix (Immediate)

### Option A: Ship tiktoken in VSIX (Quick Fix)

Add to `.vscodeignore`:
```
!node_modules/tiktoken/**
```

This restores the WASM binary and encoder files. VSIX size will increase to ~14 MB.

### Option B: Eliminate tiktoken dependency (Permanent Fix)

Replace `get_encoding("cl100k_base")` in `ContextTracker.ts` with a pure-JS estimator:
```typescript
// Replace: this._tokenizer = get_encoding("cl100k_base");
// With: Pure estimation — no WASM needed
private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
}
```

This eliminates the 5.5 MB WASM dependency entirely and makes the extension boot-safe. The 4:1 char-to-token ratio is already used as a fallback in the existing code.

### Option C: Mark tiktoken as external in esbuild (Hybrid)

In `esbuild.config.mjs`:
```javascript
external: ['vscode', 'tiktoken'],
```

This forces tiktoken to be loaded from `node_modules/` at runtime. Combined with shipping `node_modules/tiktoken/` via `.vscodeignore` negation, this ensures the WASM loads from the correct path.

---

## Verification Plan

1. Apply the fix (Option A, B, or C)
2. Run `node esbuild.config.mjs --production` — must succeed
3. Run `npx @vscode/vsce package` — must produce VSIX ≥ 3 MB (Option B) or ≥ 14 MB (Option A/C)
4. Install the VSIX in VS Code
5. Open the Extension Host output (`Developer: Toggle Developer Tools`)
6. Verify: 4 status bar items appear in the footer
7. Verify: No errors in the Extension Host console
