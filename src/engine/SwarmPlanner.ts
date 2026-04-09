import * as vscode from 'vscode';
import { AgentContract } from './ContractManager';
import { ModelRouter } from './ModelRouter';

export class SwarmPlanner {
    public async decomposeMegaprompt(megaprompt: string, useJules: boolean = false): Promise<AgentContract[]> {
        vscode.window.showInformationMessage('Auto-Continue Swarm: Analyzing Megaprompt (auto-selecting best available model)...');
        const tasks = await this._decomposePrompt(megaprompt, useJules);

        if (tasks.length === 0) {
            vscode.window.showWarningMessage('Auto-Continue Swarm: Could not parse delegates. Please check your API key or local endpoint configuration.');
            return [];
        }

        return tasks.map(t => {
            const timestampIdentifier = new Date().toISOString().replace(/[:.]/g, '-') + `-${Math.floor(Math.random() * 1000)}`;
            return {
                threadId: timestampIdentifier,
                role: t.role,
                taskDescription: t.description,
                allowedDirectories: t.allowedDirectories || ['src/'],
                readOnlyDirectories: t.readOnlyDirectories || [],
                targetHead: t.targetHead || 'Headless API',
                budgetLimit: undefined,
                localContextMax: 8192
            };
        });
    }

    private async _decomposePrompt(prompt: string, useJules: boolean): Promise<Array<{ role: string, description: string, allowedDirectories: string[], readOnlyDirectories: string[], targetHead: 'Antigravity UI' | 'Headless API' | 'Local AI' | 'GitHub Jules' }>> {
        const systemInstruction = `You are the Swarm Orchestrator Manager. Your job is to take a user's large feature request (Megaprompt) and break it down into distinct, specialized, non-overlapping tasks for Worker Agents.
You MUST output ONLY valid JSON format. No markdown blocks, no conversational text. Just the raw JSON array.

The JSON schema MUST be an array of objects matching this exact structure:
[
  {
    "role": "string (e.g., 'Frontend Worker', 'Database Engineer')",
    "description": "string (Detailed, exhaustive instructions of what exactly this agent should do. MUST include ALL context from the prompt.)",
    "allowedDirectories": ["string (e.g., 'src/ui', 'styles/')"],
    "readOnlyDirectories": ["string (e.g., 'src/api/types.ts')"],
    "targetHead": "string (MUST BE EXACTLY ONE OF: 'Antigravity UI' OR 'Headless API' OR 'Local AI' OR 'GitHub Jules')"
  }
]
- Use 'Antigravity UI' if the task requires deep codebase understanding or complex planning.
- Use 'Headless API' for parallel code generation or independent testing.
- Use 'Local AI' for fast, simple tasks like syntax checks, formatting, or simple refactors.
${useJules ? "- HIGH PRIORITY: The user specifically requested GitHub Jules! You MUST map any code-review, large refactoring, or remote-cloud tasks to 'GitHub Jules'." : ""}
`;

        const userString = `Analyze the following Megaprompt and decompose it:\n\n${prompt}`;

        try {
            let responseText = await ModelRouter.chat(systemInstruction, userString);
            
            // Clean markdown artifacts
            responseText = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();

            const parsedTasks = JSON.parse(responseText);

            if (!Array.isArray(parsedTasks)) {
                throw new Error(`Model did not return a JSON array.`);
            }

            console.log(`[SwarmPlanner] Successfully decomposed Megaprompt.`);
            return parsedTasks;
        } catch (e: any) {
            console.error(`[SwarmPlanner] Megaprompt Decomposition Failed: ${e.message}`);
        }

        return [];
    }
}
