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

        const systemPrompt = `You are a specialized Swarm Agent with the role: ${contract.role}.
Your goal is to complete the assigned task through reasoning and text output. 
Think step-by-step. 
If you determine that the task is fully complete, you MUST output the exact string: [TASK_COMPLETE] on its own line to signal termination.`;

        let history: any[] = [{ role: "user", parts: [{ text: `Task Description: ${contract.taskDescription}` }] }];
        let maxIterations = 8;
        let iteration = 0;

        while (iteration < maxIterations) {
            iteration++;

            const userPrompt = `History of steps so far:\n${JSON.stringify(history, null, 2)}\n\nAnalyze the history and take the next step towards completing the task. Remember to output [TASK_COMPLETE] if finished.`;
            
            console.log(`[Local AI] Worker ${contract.role} thinking (Iteration ${iteration})...`);
            
            try {
                const responseStr = await ModelRouter.chat(systemPrompt, userPrompt);
                
                // Track real approximate tokens
                const estimatedTokens = Math.ceil((userPrompt.length + responseStr.length) / 4);
                this._budgetManager.recordLocalContextAddition(contract.threadId, estimatedTokens);

                history.push({ role: "assistant", parts: [{ text: responseStr }] });

                if (responseStr.includes('[TASK_COMPLETE]')) {
                    console.log(`[Local AI] Worker ${contract.role} detected completion signal.`);
                    break;
                }

                if (this._budgetManager.isLocalContextCritical(contract.threadId)) {
                    console.log(`[Local AI] Context Window critical for ${contract.role}. Triggering Auto-Summary.`);
                    vscode.window.showInformationMessage(`[Local AI] Context Window critical for ${contract.role}. Auto-Summarizing to prevent hallucinations...`);
                    
                    await this._autoSummarizeAndReset(history, contract);
                } else {
                    history.push({ role: "user", parts: [{ text: "Please continue with the next logical step." }] });
                }

            } catch (error: any) {
                console.error(`[Local AI] Worker ${contract.role} encountered an error: ${error.message}`);
                history.push({ role: "system", parts: [{ text: `Error encountered: ${error.message}. Please adjust your strategy and retry.` }] });
                // Prevent tight failure loop
                await new Promise(resolve => setTimeout(resolve, 2000));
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
