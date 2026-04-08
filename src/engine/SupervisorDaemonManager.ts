import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import * as http from 'http';
import * as fs from 'fs';

export class SupervisorDaemonManager {
    private _context: vscode.ExtensionContext;
    private _pythonDaemonProc?: cp.ChildProcess;
    private _reactServer?: http.Server;
    private _isShuttingDown: boolean = false;

    constructor(context: vscode.ExtensionContext) {
        this._context = context;
    }

    public start() {
        this._isShuttingDown = false;
        this.spawnPythonDaemon();
        this.startStaticServer();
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

    private startStaticServer() {
        if (this._isShuttingDown) return;

        const dashboardDistDir = path.join(this._context.extensionPath, 'commander-dashboard', 'dist');
        if (!fs.existsSync(dashboardDistDir)) {
            console.error('[Daemon] Dashboard static files missing! Verify commander-dashboard/dist exists.');
            return;
        }

        const mimeTypes: { [key: string]: string } = {
            '.html': 'text/html',
            '.js': 'text/javascript',
            '.css': 'text/css',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.svg': 'image/svg+xml',
            '.json': 'application/json'
        };

        this._reactServer = http.createServer((req, res) => {
            let urlPath = req.url || '/';
            if (urlPath === '/') urlPath = '/index.html';
            
            let filePath = path.join(dashboardDistDir, urlPath);
            
            // Basic security against directory traversal
            if (!filePath.startsWith(dashboardDistDir)) {
                res.writeHead(403);
                res.end();
                return;
            }

            // SPA catch-all
            if (!fs.existsSync(filePath)) {
                filePath = path.join(dashboardDistDir, 'index.html');
            }

            const extname = path.extname(filePath).toLowerCase();
            const contentType = mimeTypes[extname] || 'application/octet-stream';

            fs.readFile(filePath, (error, content) => {
                if (error) {
                    res.writeHead(500);
                    res.end(`Server Error: ${error.code}\n`);
                } else {
                    res.writeHead(200, { 'Content-Type': contentType });
                    res.end(content, 'utf-8');
                }
            });
        });

        this._reactServer.listen(5174, 'localhost', () => {
            console.log('[SupervisorDaemonManager] Static dashboard server running at http://localhost:5174');
        });
    }

    public dispose() {
        this._isShuttingDown = true;
        console.log('[SupervisorDaemonManager] Tearing down managed processes...');
        if (this._pythonDaemonProc) {
            this._pythonDaemonProc.kill('SIGTERM');
        }
        if (this._reactServer) {
            this._reactServer.close();
        }
    }
}
