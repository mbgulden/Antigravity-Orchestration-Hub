import * as vscode from 'vscode';
import { AgentContract, ContractManager } from './ContractManager';
import { BudgetManager } from './BudgetManager';
import { ModelRouter } from './ModelRouter';

export class LocalExecutor {
    constructor(
        private _contractManager: ContractManager,
        private _budgetManager: BudgetManager
    ) {}

    public async execute(contract: AgentContract): Promise<void> {
        console.log(`[Local AI] Starting Swarm Worker: ${contract.role} (${contract.threadId})`);

        let history: any[] = [{ role: "user", parts: [{ text: "Begin execution." }] }];
        let maxIterations = 8;
        let iteration = 0;

        // MVP Placeholder: Simulate work loop with auto-summary
        while (iteration < maxIterations) {
            iteration++;

            // Mock Tracking - Every iter adds 1500 tokens of "context"
            const simulatedTokens = 1500;
            this._budgetManager.recordLocalContextAddition(contract.threadId, simulatedTokens);

            if (this._budgetManager.isLocalContextCritical(contract.threadId)) {
                console.log(`[Local AI] Context Window critical for ${contract.role}. Triggering Auto-Summary.`);
                vscode.window.showInformationMessage(`[Local AI] Context Window critical for ${contract.role}. Auto-Summarizing to prevent hallucinations...`);
                
                await this._autoSummarizeAndReset(history, contract);
                continue;
            }

            await new Promise(resolve => setTimeout(resolve, 3000));
            // Let's pretend it finishes on iter 3
            if (iteration >= 3) {
                break;
            }
        }

        console.log(`[Local AI] Completed Swarm Worker: ${contract.role} (${contract.threadId})`);

        // Clean up contract
        this._contractManager.resolveContract(contract.threadId);
        this._budgetManager.resolveThread(contract.threadId);
        vscode.window.showInformationMessage(`Swarm Agent [${contract.role}] completed its local task.`);
    }

    private async _autoSummarizeAndReset(history: any[], contract: AgentContract): Promise<void> {
        console.log(`[Local AI] Performing Auto-Summary for thread ${contract.threadId}`);

        const systemInstruction = "You are a context condenser. Review the provided internal logs of what an agent has done so far, and output a strict, compressed, highly-dense bulleted summary of current state to prevent maximum token context exceedance. Discard fluff. Keep exact facts.";
        const userPrompt = `Summarize the following history:\n${JSON.stringify(history)}`;

        try {
            const summary = await ModelRouter.chat(systemInstruction, userPrompt);
            
            history.length = 0;
            history.push({ role: "system", parts: [{ text: "Resuming task with summarized context:\n" + summary }] });
            
            this._budgetManager.resetLocalContext(contract.threadId, 500); // Reset to ~500 tokens
            console.log(`[Local AI] Auto-summary complete. Window reset.`);
        } catch (e: any) {
            console.error(`[Local AI] Auto-summary failed: ${e.message}`);
            // Fallback to primitive truncate if local LLM fails
            history.splice(0, Math.floor(history.length / 2));
            this._budgetManager.resetLocalContext(contract.threadId, 4000);
        }
    }
}
