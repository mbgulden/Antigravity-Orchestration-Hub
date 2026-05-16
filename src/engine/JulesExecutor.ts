import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { exec, execFile } from 'child_process';
import { AgentContract, ContractManager } from './ContractManager';
import { BudgetManager } from './BudgetManager';
import { DashboardWebview } from '../ui/DashboardWebview';
import { TelemetryRouter } from '../loggers/TelemetryRouter';

export interface JulesExecutionOptions {
    scoutBranch?: string;
    isScoutMission?: boolean;
}

export class JulesExecutor {
    constructor(
        private _contractManager: ContractManager,
        private _budgetManager: BudgetManager
    ) {}

    private _broadcastStream(threadId: string, role: string, message: string, type: 'info' | 'error' | 'success' = 'info') {
        const panel = DashboardWebview.currentPanel?.getWebview();
        if (panel) {
            panel.postMessage({
                command: 'streamLog',
                log: { timestamp: Date.now(), threadId, role, message, type }
            });
        }
    }

    private _updateSwarmDashboard(message: string) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) return;
        const artifactsDir = path.join(workspaceFolders[0].uri.fsPath, '.agents', 'artifacts');
        if (!fs.existsSync(artifactsDir)) {
            fs.mkdirSync(artifactsDir, { recursive: true });
        }
        const dashboardPath = path.join(artifactsDir, 'swarm_dashboard.md');
        let currentContent = '';
        if (fs.existsSync(dashboardPath)) {
            currentContent = fs.readFileSync(dashboardPath, 'utf8');
        }
        const timestamp = new Date().toISOString();
        const appendText = `\n- **[${timestamp}] JULES CLOUD:** ${message}`;
        fs.writeFileSync(dashboardPath, currentContent + appendText, 'utf8');
    }

    private async _executeShellCommand(cwd: string, command: string, args?: string[]): Promise<string> {
        return new Promise((resolve, reject) => {
            if (args) {
                execFile(command, args, { cwd, shell: false }, (error, stdout, stderr) => {
                    if (error) {
                        reject(error);
                    } else {
                        resolve(stdout.trim());
                    }
                });
            } else {
                exec(command, { cwd }, (error, stdout, stderr) => {
                    if (error) {
                        reject(error);
                    } else {
                        resolve(stdout.trim());
                    }
                });
            }
        });
    }

    public async execute(contract: AgentContract, options?: JulesExecutionOptions): Promise<void> {
        TelemetryRouter.routeEvent(contract.threadId, { level: 'info', message: `[GitHub Jules] Starting Cloud Swarm Worker: ${contract.role}` });
        this._broadcastStream(contract.threadId, contract.role, 'Starting GitHub Jules Cloud Orchestration...');
        this._updateSwarmDashboard(`Initializing session for ${contract.role} (${contract.threadId})...`);

        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            this._broadcastStream(contract.threadId, contract.role, 'Failed: No workspace active', 'error');
            return;
        }
        
        const cwd = workspaceFolders[0].uri.fsPath;
        const isGitRepo = fs.existsSync(path.join(cwd, '.git'));
        
        if (!isGitRepo) {
            this._broadcastStream(contract.threadId, contract.role, 'Failed: Jules requires a Git repository to sync changes.', 'error');
            vscode.window.showErrorMessage('[GitHub Jules] Failed: Current workspace must be a Git repository.');
            return;
        }

        try {
            // Step 1: Snapshot and Push branch
            this._broadcastStream(contract.threadId, contract.role, 'Checkpointing local code to GitHub...');
            this._updateSwarmDashboard('Pushing uncommitted local state to GitHub remote branch...');
            
            // Phase 4: Construct Full Execution Payload & Context Continuity
            let decisionContext = "";
            const artifactsDir = path.join(cwd, '.agents', 'artifacts');
            const decisionLogPath = path.join(artifactsDir, 'decision_log.md');
            
            if (fs.existsSync(decisionLogPath)) {
                decisionContext = fs.readFileSync(decisionLogPath, 'utf8').trim();
                fs.writeFileSync(decisionLogPath, '', 'utf8'); // Clean the log locally
            }

            // DYNAMIC AGENTS.MD INJECTION (BEFORE COMMIT)
            const agentsMdPath = path.join(cwd, 'AGENTS.md');
            let baseAgentsMd = "";
            if (fs.existsSync(agentsMdPath)) {
                baseAgentsMd = fs.readFileSync(agentsMdPath, 'utf8');
                const separatorIndex = baseAgentsMd.indexOf('--- DYNAMIC SWARM CONTEXT ---');
                if (separatorIndex !== -1) {
                    baseAgentsMd = baseAgentsMd.substring(0, separatorIndex).trim();
                }
            }
            
            if (decisionContext) {
                const dynamicContext = `\n\n--- DYNAMIC SWARM CONTEXT ---\n**Thread ID:** ${contract.threadId}\n\n${decisionContext}\n`;
                fs.writeFileSync(agentsMdPath, baseAgentsMd + dynamicContext, 'utf8');
            }

            try {
                if (options?.scoutBranch) {
                    await this._executeShellCommand(cwd, `git checkout -b ${options.scoutBranch}`);
                }
                
                await this._executeShellCommand(cwd, 'git add .');
                await this._executeShellCommand(cwd, `git commit -m "Auto-checkpoint & Context Sync for Jules Cloud Review [${contract.threadId}]"`);
            } catch (e) {
                // Ignore empty-commit errors
            }
            
            if (options?.scoutBranch) {
                await this._executeShellCommand(cwd, `git push origin ${options.scoutBranch}`);
                await this._executeShellCommand(cwd, `git checkout -`);
            } else {
                await this._executeShellCommand(cwd, 'git push');
            }

            let promptPayload = contract.taskDescription;

            if (contract.scopeBox) {
                const scopeBoxJson = JSON.stringify(contract.scopeBox, null, 2);
                promptPayload = `[STRICT SCOPE BOX ENFORCEMENT]
You are bound absolutely by the following JSON boundary configuration. You must NOT read or modify files outside \`allowed_files\`. You must NOT enter \`forbidden_directories\`.

${scopeBoxJson}

**Jules' Implementation Rule:** If you attempt to use any tool to read or modify a file outside the \`allowed_files\` array, the Orchestrator will instantly reject the tool call with a hard 403-style boundary error. When you hit a 403, you MUST trigger a contextual rewind, pause, and formulate a new approach using only allowed files.

[TASK DESCRIPTION]
${contract.taskDescription}

[ROUTING IDENTIFIER: ${contract.threadId}]
You are bound to ExecutionID ${contract.threadId}. Ensure all your commits, artifact emission blocks, and final markdown pull request bodies lead with "[ExecutionState: ${contract.threadId}]" precisely.`;
            }

            // Step 2: Spawn Jules Remote worker 
            this._broadcastStream(contract.threadId, contract.role, 'Spawning Remote Cloud Session...');
            this._updateSwarmDashboard(`Executing 'jules remote new' with task definition...`);
            
            const julesRes = await this._executeShellCommand(cwd, 'jules', ['remote', 'new', '--repo', '.', '--session', promptPayload]);
            
            // Expected stdout: Session spawned! Session ID: sub-task-xyz
            // Or something similar. We log whatever Jules returns
            const sessionMatch = julesRes.match(/(Session ID|session_id|id)[:=]\s*([A-Za-z0-9_-]+)/i);
            let sessionId = sessionMatch ? sessionMatch[2] : 'UNKNOWN_SESSION';
            
            this._broadcastStream(contract.threadId, contract.role, `Jules Session Active! ID: ${sessionId}`, 'success');
            this._updateSwarmDashboard(`Jules Cloud Session natively initiated. Session ID: **${sessionId}**.\n\nRaw output:\n\`\`\`bash\n${julesRes}\n\`\`\``);

            // Jules is asynchronous, we do not block the node thread on pull. We instruct the user to run pull later.
            // Ideally Jules notifies via webhook, but for CLI we yield text.
            vscode.window.showInformationMessage(`GitHub Jules session spawned: ${sessionId}.`);
            
        } catch (e: any) {
            TelemetryRouter.bubbleCritical(contract.threadId, `Execution Failed: ${e.message}`);
            this._broadcastStream(contract.threadId, contract.role, `Shell exception: ${e.message}`, 'error');
            this._updateSwarmDashboard(`CRITICAL ERROR during Jules Orchestration: ${e.message}`);
        }

        this._contractManager.resolveContract(contract.threadId);
        this._budgetManager.resolveThread(contract.threadId);
        TelemetryRouter.routeEvent(contract.threadId, { level: 'info', message: `[GitHub Jules] Completed setup for: ${contract.role}` });
    }
}
