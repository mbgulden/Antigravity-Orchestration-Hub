# Commander Dashboard Loading Failure: Root Cause Analysis

## The Problem
When launching the "View Lineage Dashboard" in a packaged, production extension environments, the browser opens `localhost:5173` but displays a completely **blank white page**. The tab title correctly says "commander-dashboard", indicating the core HTML is served, but no interactive UI loads.

## Finding: The 4 Interlocking Root Causes

### 1. Flawed Production Serving Strategy (`SupervisorDaemonManager.ts`)
The `SupervisorDaemonManager.ts` currently launches the dashboard by executing `npm run dev`:
```typescript
const dashboardDir = path.join(this._context.extensionPath, 'commander-dashboard');
this._reactDashboardProc = cp.spawn('npm', ['run', 'dev'], { cwd: dashboardDir, shell: true });
```
This runs the `vite` development server. A Vite dev server requires the raw React source code (`.tsx`) to transpile on the fly. It is fundamentally inappropriate for production/packaged extensions.

### 2. Missing Source Files (`.vscodeignore`)
Because the `.vscodeignore` file explicitly excludes the dashboard's source code:
```text
# Redundant dashboard source files (dist/ already has the build)
commander-dashboard/src/**
```
When `vite` serves the `index.html`, the browser attempts to execute `<script type="module" src="/src/main.tsx"></script>`. Since `src/main.tsx` is completely missing from the `.vsix` package, the browser gets a 404, resulting in the dreaded blank white screen.

### 3. Missing Vite Configuration (`**/*.ts` ignored)
The `.vscodeignore` also globally strips TypeScript files:
```text
# .vscodeignore
**/*.ts
```
This unintentionally deletes `commander-dashboard/vite.config.ts` from the packaged `.vsix`. Because the config is missing, Vite ignores the explicit `5174` strictPort rule and falls back to its default port `5173`. 

### 4. Hardcoded Port Quirks (`extension.ts`)
In `src/extension.ts`, the URI opener attempts to dynamically guess between `5173` (prod fallback) and `5174` (dev config) due to the above config mismatch:
```typescript
const isDev = context.extensionMode === vscode.ExtensionMode.Development;
const port = isDev ? 5174 : 5173;
vscode.env.openExternal(vscode.Uri.parse(`http://localhost:${port}`));
```

---

## The "Flawless" Solution Set

To ensure this extension can be installed cleanly on any local machine or VM without relying on development dependencies (`vite`, `npm install`), we must transition to a static production build.

### 1. Pre-build the Dashboard before Packaging
Add a step in your `package.json` package script to build the dashboard into `dist/`.
```json
"scripts": {
    "dashboard:build": "cd commander-dashboard && npm install && npm run build",
    "package": "npm run dashboard:build && node esbuild.config.mjs --production && npx @vscode/vsce package"
}
```

### 2. Serve the Pre-built Static Files
Instead of spawning `npm run dev`, `SupervisorDaemonManager.ts` should spawn a lightweight static server pointing to `commander-dashboard/dist`. Alternatively (and more securely), you can spin up a native Node.js HTTP server directly inside the extension to serve those assets dynamically without external `npm` dependencies.

If using a native static server inside `SupervisorDaemonManager.ts`:
```typescript
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

// Launch a static file server targeting path.join(dashboardDir, 'dist')
```

### 3. Clean up `.vscodeignore`
Ensure that `commander-dashboard/dist/**` is successfully packaged into the `.vsix`. We can keep ignoring `commander-dashboard/src/**` and `commander-dashboard/node_modules/**` because the production extension will NO LONGER need `vite` or raw `.tsx` files.

### 4. Remove Dynamic Port Switching
Align the static server to consistently host on a single designated port (e.g., `5173` or `5174`) in both Development and Production, eliminating the need for `isDev ? 5174 : 5173`.
