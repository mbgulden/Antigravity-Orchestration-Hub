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
            console.warn(`[OrchestratorAgent] Detected Swarm Stagnation. Agent '${activeContracts[0].role}' stalled for >120s. Initiating Rescue Nudge...`);
            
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

            // Standard Drifting / Looping Nudge
            console.log(`[OrchestratorAgent] Pushing systemic nudge via Native Backdoor.`);
            const rescuePrompt = `[System Override] Antigravity Orchestrator detected stagnation (inactive > 120s). Do not apologize. Briefly restate your current micro-objective and immediately take the next actionable step. If you are stuck, ask for help from humans or Jules.`;
            await this._cdpHandler.injectPrompt(rescuePrompt);
            this._consecutiveStalls = 0; // Give it 2 more minutes to recover
        }
    }
}
