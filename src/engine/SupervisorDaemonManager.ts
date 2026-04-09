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
    private _outputChannel: vscode.OutputChannel;
    private _healthCheckFailures: number = 0;
    private _healthCheckTimer?: NodeJS.Timeout;

    constructor(context: vscode.ExtensionContext) {
        this._context = context;
        this._outputChannel = vscode.window.createOutputChannel('Supervisor Daemon');
    }

    public start() {
        this._isShuttingDown = false;
        this.spawnPythonDaemon();
        this.startStaticServer();
        this.startHealthCheck();
    }

    private spawnPythonDaemon() {
        if (this._isShuttingDown) return;

        const daemonDir = path.join(this._context.extensionPath, '.agents', 'skills', 'swarm_orchestrator');
        this._outputChannel.appendLine(`[SupervisorDaemonManager] Spawning Python Daemon from: ${daemonDir}`);

        // Inject active context directly into the daemon process
        const env = Object.assign({}, process.env) as any;
        
        let workspaceRoot = '';
        if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
            workspaceRoot = vscode.workspace.workspaceFolders[0].uri.fsPath;
            env['ANTIGRAVITY_WORKSPACE'] = workspaceRoot;
            
            const intentPath = path.join(workspaceRoot, '.antigravity', 'resume_intent.json');
            if (fs.existsSync(intentPath)) {
                try {
                    const raw = fs.readFileSync(intentPath, 'utf8');
                    const intent = JSON.parse(raw);
                    env['PHOENIX_INTENT_VERSION'] = intent.version || '';
                    env['PHOENIX_INTENT_TIMESTAMP'] = intent.timestamp || '';
                    this._outputChannel.appendLine(`[SupervisorDaemonManager] Bound Phoenix Intent to Daemon Context (v${intent.version})`);
                } catch(e) {
                    // Ignore parsing error
                }
            }
        }

        this._pythonDaemonProc = cp.spawn('python', ['supervisor_daemon.py'], { cwd: daemonDir, env: env });

        this._pythonDaemonProc.stdout?.on('data', (data) => {
            this._outputChannel.append(`[STDOUT] ${data}`);
        });
        
        this._pythonDaemonProc.stderr?.on('data', (data) => {
            this._outputChannel.append(`[STDERR] ${data}`);
            console.warn(`[Daemon Error] ${data}`);
        });

        this._pythonDaemonProc.on('close', (code) => {
            this._outputChannel.appendLine(`[SupervisorDaemonManager] Python Daemon exited with code ${code}`);
            this._pythonDaemonProc = undefined;
            // Immediate Resuscitation if not expected shutdown
            if (!this._isShuttingDown) {
                vscode.window.showWarningMessage('Swarm Supervisor Daemon crashed. Attempting resuscitation...');
                setTimeout(() => this.spawnPythonDaemon(), 3000);
            }
        });
    }

    private startHealthCheck() {
        if (this._isShuttingDown) return;

        this._healthCheckTimer = setTimeout(() => {
            const req = http.get('http://127.0.0.1:5001/api/health', (res) => {
                if (res.statusCode === 200) {
                    this._healthCheckFailures = 0;
                } else {
                    this._healthCheckFailures++;
                }
                this.startHealthCheck();
            });

            req.on('error', (err) => {
                this._healthCheckFailures++;
                this._outputChannel.appendLine(`[HealthCheck] Failed to ping daemon: ${err.message}`);
                
                if (this._healthCheckFailures >= 6) {
                    this._outputChannel.appendLine(`[HealthCheck] ${this._healthCheckFailures} consecutive failures. Silently restarting daemon...`);
                    this._healthCheckFailures = 0;
                    if (this._pythonDaemonProc) {
                        try {
                            this._pythonDaemonProc.kill('SIGKILL');
                        } catch (e) {
                            // Ignore kill errors
                        }
                        this._pythonDaemonProc = undefined;
                    }
                    this.spawnPythonDaemon();
                }
                this.startHealthCheck();
            });

            req.end();
        }, 10000); // Check every 10 seconds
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

        this._reactServer.on('error', (e: any) => {
            if (e.code === 'EADDRINUSE') {
                console.warn(`[SupervisorDaemonManager] Port 5174 is busy! Retrying...`);
                setTimeout(() => {
                    if (!this._isShuttingDown) {
                        this._reactServer?.close();
                        this._reactServer?.listen(5174, '127.0.0.1');
                    }
                }, 5000);
            } else {
                console.error(`[SupervisorDaemonManager] Static server error:`, e);
            }
        });

        this._reactServer.on('error', (e: any) => {
            if (e.code === 'EADDRINUSE') {
                console.warn(`[SupervisorDaemonManager] Port 5174 is busy! Retrying...`);
                setTimeout(() => {
                    if (!this._isShuttingDown) {
                        if (this._reactServer) {
                            this._reactServer.close();
                            this._reactServer.listen(5174, '127.0.0.1');
                        }
                    }
                }, 5000);
            } else {
                console.error(`[SupervisorDaemonManager] Static server error:`, e);
            }
        });

        this._reactServer.listen(5174, '127.0.0.1', () => {
            console.log('[SupervisorDaemonManager] Static dashboard server running at http://127.0.0.1:5174');
        });
    }

    public dispose() {
        this._isShuttingDown = true;
        if (this._healthCheckTimer) {
            clearTimeout(this._healthCheckTimer);
        }
        console.log('[SupervisorDaemonManager] Tearing down managed processes...');
        if (this._pythonDaemonProc) {
            this._pythonDaemonProc.kill('SIGTERM');
        }
        if (this._reactServer) {
            this._reactServer.close();
        }
        this._outputChannel.dispose();
    }
}
