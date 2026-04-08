# Phase 2 Implementation Report: Eliminate Silent Daemon Failures & VBS Bootstrapping (Report 5.2)

This report details the architectural transition to eliminate brittle Windows Startup (`.vbs`) bootstrapping and replace it with a robust, TypeScript-bound `SupervisorDaemonManager` that grants the extension 100% lifecycle control over the Antigravity Swarm processes.

---

## 1. The Core Architectural Pivot

Currently, the extension relies on injecting `Start-SwarmCommander.vbs` deep into the Windows `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup` directory. 

**The Problem**:
1. **Silent Failures**: If the Python daemon (`supervisor_daemon.py`) crashes mid-session, the extension simply catches API routing errors and fails silently. It has no mechanism to reboot the dead process.
2. **Process Orphanage**: If the user closes VS Code or uninstalls the extension, the VBS script remains in Windows Startup, leaving zombie processes clinging to ports 5001/5002 forever.
3. **Environment Brittleness**: Hardcoding `cmd /c` executions inside a VBS script bypasses native Node `child_process` error bubbling, preventing graceful degradation or log extraction.

**The Solution**:
Completely deprecate the VBS installation prompt inside `extension.ts`. Implement `SupervisorDaemonManager.ts` to utilize Node.js `child_process.spawn()` to hook the Python Daemon and React Dashboard directly into the VS Code extension Host context, ensuring they spin up and shut down directly alongside the Editor.

---

## 2. Refactoring `extension.ts`

We must tear out the legacy startup logic and bind the new Supervisor Manager.

### [DELETE] Remove Background Auto-Startup Injection Prompt
Delete lines `363-388` in `src/extension.ts`:
```typescript
// DELETE this block
const startupFolder = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', ...);
const vbsPath = path.join(startupFolder, 'Start-SwarmCommander.vbs');
if (!fs.existsSync(vbsPath)) {
    vscode.window.showInformationMessage( "Antigravity Orchestration Hub: Do you want to automatically start...", "Yes, Install", "Later" ).then( ... )
}
```

### [MODIFY] Bind `SupervisorDaemonManager`
Inject the new Manager near the core engine initialization area.

```typescript
import { SupervisorDaemonManager } from './engine/SupervisorDaemonManager';

// INSIDE activate():
const daemonManager = new SupervisorDaemonManager(context);
daemonManager.start();

// Ensure death with extension:
context.subscriptions.push(daemonManager);
```

---

## 3. Creating `SupervisorDaemonManager.ts`

This new core module will monitor the child processes, handle `stdout` bindings for debugging, and implement a resuscitation heartbeat.

### [NEW] `src/engine/SupervisorDaemonManager.ts`

```typescript
import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';

export class SupervisorDaemonManager {
    private _context: vscode.ExtensionContext;
    private _pythonDaemonProc?: cp.ChildProcess;
    private _reactDashboardProc?: cp.ChildProcess;
    private _isShuttingDown: boolean = false;

    constructor(context: vscode.ExtensionContext) {
        this._context = context;
    }

    public start() {
        this._isShuttingDown = false;
        this.spawnPythonDaemon();
        this.spawnReactDashboard();
    }

    private spawnPythonDaemon() {
        if (this._isShuttingDown) return;

        const daemonDir = path.join(this._context.extensionPath, '.agents', 'skills', 'swarm_orchestrator');
        console.log(`[SupervisorDaemonManager] Spawning Python Daemon from: ${daemonDir}`);

        this._pythonDaemonProc = cp.spawn('python', ['supervisor_daemon.py'], { cwd: daemonDir });

        this._pythonDaemonProc.stdout?.on('data', (data) => console.log(`[Daemon] ${data}`));
        this._pythonDaemonProc.stderr?.on('data', (data) => console.warn(`[Daemon Error] ${data}`));

        this._pythonDaemonProc.on('close', (code) => {
            console.log(`[SupervisorDaemonManager] Python Daemon exited with code ${code}`);
            this._pythonDaemonProc = undefined;
            // Immediate Resuscitation if not expected shutdown
            if (!this._isShuttingDown) {
                vscode.window.showWarningMessage('Antigravity Daemon crashed. Attempting resuscitation...');
                setTimeout(() => this.spawnPythonDaemon(), 3000);
            }
        });
    }

    private spawnReactDashboard() {
        if (this._isShuttingDown) return;

        const dashboardDir = path.join(this._context.extensionPath, 'commander-dashboard');
        // In OS native terminal to allow vite to act normally (use shell: true for npm paths)
        this._reactDashboardProc = cp.spawn('npm', ['run', 'dev'], { cwd: dashboardDir, shell: true });

        this._reactDashboardProc.on('close', (code) => {
             this._reactDashboardProc = undefined;
             // We do NOT resuscitate the dashboard aggressively to avoid infinite port crash loops
        });
    }

    public dispose() {
        this._isShuttingDown = true;
        console.log('[SupervisorDaemonManager] Tearing down managed processes...');
        if (this._pythonDaemonProc) {
            this._pythonDaemonProc.kill('SIGTERM');
        }
        if (this._reactDashboardProc) {
            this._reactDashboardProc.kill('SIGTERM');
        }
    }
}
```

---

## 4. Verification & Clean-Up
- Upon implementing this phase, users will need to manually delete the legacy `.vbs` script from their Windows `%APPDATA%` Startup folder to prevent port concurrency crashes (`EADDRINUSE`) between the legacy script and the new Node spawned instance.
- Running `npm run dev` out of `commander-dashboard` binds the Vite port correctly alongside the VS Code context.

*Prepared by Antigravity Agent*
