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
