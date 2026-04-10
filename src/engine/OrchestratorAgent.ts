import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { StateManager } from '../state/StateManager';
import { ContextTracker } from './ContextTracker';
import { ContractManager } from './ContractManager';
import { CDPHandler } from './CDPHandler';

export class OrchestratorAgent {
    private _interval: NodeJS.Timeout | null = null;
    private _lastObservedTokens: number = 0;
    private _consecutiveStalls: number = 0;

    constructor(
        private _stateManager: StateManager,
        private _contextTracker: ContextTracker,
        private _contractManager: ContractManager,
        private _cdpHandler: CDPHandler
    ) {}

    public start() {
        if (this._interval) return;
        
        console.log('[OrchestratorAgent] Initiating Autonomous Intelligence Layer background loop (60s tick).');
        this._interval = setInterval(() => this.tick(), 60000); // 60s
    }

    public stop() {
        if (this._interval) {
            clearInterval(this._interval);
            this._interval = null;
        }
    }

    public async tick() {
        if (!this._stateManager.isActive) return;

        // 1. Evaluate Context Health (Are we stuck?)
        const currentHealth = this._contextTracker.getHealthPercentage();
        const tokens = this._contextTracker.getEstimatedTokens();
        
        if (tokens === this._lastObservedTokens) {
            this._consecutiveStalls++;
        } else {
            this._consecutiveStalls = 0;
            this._lastObservedTokens = tokens;
        }

        // Tier 1 Check: Are there active contracts but we've been stalled for >2 ticks (120s)?
        const activeContracts = this._contractManager.getAllContracts().filter(c => c.status === 'active');
        
        if (activeContracts.length > 0 && this._consecutiveStalls >= 2) {
            console.warn(`[OrchestratorAgent] Detected Swarm Stagnation. Agent '${activeContracts[0].role}' stalled for >120s. Initiating Wipe and Restart...`);
            
            // Tier 1 Check: Have they marked task.md as completely done, but simply forgot to yield?
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (workspaceFolders && workspaceFolders.length > 0) {
                const taskIdPath = path.join(workspaceFolders[0].uri.fsPath, '.agents', 'artifacts', 'task.md');
                if (fs.existsSync(taskIdPath)) {
                    const taskContent = fs.readFileSync(taskIdPath, 'utf8');
                    // Simple heuristic
                    if (!taskContent.includes('[ ]') && !taskContent.includes('[/]')) {
                        console.log(`[OrchestratorAgent] Heuristic matches task completion. Auto-yielding for agent.`);
                        // Push an auto yield via backdoor if they forgot to execute it natively
                        await this._cdpHandler.injectPrompt(`You seem to have completed the task but forgot to yield! Please execute: curl http://127.0.0.1:5001/api/swarm/yield`);
                        this._consecutiveStalls = 0; // Reset after nudge
                        return;
                    }
                }
            }

            // Execute Phase C Context Wipe
            await this.triggerWipeAndRestart(activeContracts[0].role);
            this._consecutiveStalls = 0; // Reset after wipe
        }

        // Tier 2 Check: Jules Suggested Task Crawling (12-hour intervals)
        this._executeJulesProactiveTriageCheck();
    }

    private _lastJulesSync: number = 0;

    private async _executeJulesProactiveTriageCheck() {
        const now = Date.now();
        // 12 hour check
        if (now - this._lastJulesSync > 12 * 60 * 60 * 1000) {
            this._lastJulesSync = now;
            console.log('[OrchestratorAgent] 12-hour Ticker: Initiating Jules Proactive Triage crawler...');
            
            // Workflow 2 Hook: This is where we will invoke the Jules API to fetch `/suggested-tasks`
            // If the filter aligns with AGENTS.md, we automatically accept them.
            // For now, this serves as the scheduled background scaffolding.
            
            this._stateManager.incrementStat('files'); // Stub analytic bump
        }
    }

    /**
     * Executes Jules Workflow 4: The Aggressive Red-Team Penetration Test.
     * Can be invoked natively by the SwarmOrchestrator when verifying a junior agent's PR.
     */
    public async triggerDefensiveSecurityReview(targetBranch: string, targetFile?: string): Promise<void> {
        console.warn(`[OrchestratorAgent] Workflow 4 Triggered: Spawning Jules SecOps Agent on branch ${targetBranch}`);
        
        let targetInstruction = `Analyze branch ${targetBranch}.`;
        if (targetFile) {
            targetInstruction = `Deeply analyze the modifications in ${targetFile}.`;
        }

        const securityPrompt = `
You are a senior security engineer and backend architect. Your job is to aggressively audit and stress test my application for real-world vulnerabilities, misconfigurations, and failure points. Do not give generic advice. Be specific, technical, and assume this app will be exposed to malicious users.

App overview:
- App type: web app
- Tech stack: TypeScript / Antigravity IDE Extension
- Hosting: Local Node.js runtime / VS Code Electron Sandbox

Code or system to analyze:
${targetInstruction}

1. Identify all possible security vulnerabilities in this system. This includes exposed secrets, missing authentication, insecure direct object references, or improper input validation. 
2. For each vulnerability you find, explain exactly how it could be exploited in a real-world scenario. Show a simple example of an attack. 
3. Rate the severity and explain the business impact. 
4. Evaluate how the system behaves under load. Identify what breaks and what would cause failed requests or downtime. 
5. Analyze trust and data risks. Explain what user data is at risk if compromised. 
6. Provide a prioritized fix plan. List what should be fixed first, explain exactly how to fix it, and suggest specific tools, libraries, or architectural improvements where relevant.
7. Think like an attacker. If you had 24 hours to break this app, explain what you would target first and the fastest way to cause damage or extract value. Be brutally honest. Do not simplify your answer.
        `.trim();

        // Normally we would invoke JulesExecutor here programmatically.
        // For visibility during this phase, we inject it directly into the local active worker 
        // OR spawn it headless if configured for cloud.
        await this._cdpHandler.injectPrompt(`[JULES WORKFLOW 4: SEC-OPS AUDIT]\n${securityPrompt}`);
    }

    /**
     * Executes the Golden Path Course Correction (Phase C).
     * Resets the session context and places the agent directly onto the solution path.
     */
    public async triggerWipeAndRestart(agentRole: string): Promise<void> {
        console.warn(`[OrchestratorAgent] Course correcting '${agentRole}'. Initiating Phase C: Golden Path Reset...`);
        
        // 1. Open a fresh conversation in the Antigravity IDE
        await this._cdpHandler.createNewConversation();
        
        // Let the DOM swap panels (1500ms safety buffer)
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // 2. Reset the telemetry token tracking to zero
        this._contextTracker.resetContext();
        
        // 3. Inject the Golden Path Directive
        const goldenPathPrompt = `[SYSTEM: COURSE CORRECTION — GOLDEN PATH ACTIVE]\n\nThe Antigravity Orchestrator has course-corrected the '${agentRole}' session. The previous approach was not the optimal path.\n\n[GOLDEN PATH DIRECTIVE]: You are starting fresh with a clean context. Read your 'task.md' to understand the current objective. Focus exclusively on the most direct, proven path to completion. You have full context clarity — use it wisely.`;
        
        await this._cdpHandler.injectPrompt(goldenPathPrompt);
        console.log(`[OrchestratorAgent] Phase C complete. '${agentRole}' placed onto the Golden Path.`);
    }
}
