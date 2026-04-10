import * as vscode from 'vscode';
import { AgentContract } from './ContractManager';
import { ModelRouter } from './ModelRouter';
import type { PersonaId } from './PersonaTypes';
import { isValidPersonaId, getPersona, getAllPersonaIds } from './PersonaRegistry';

/**
 * SwarmPlanner — Megaprompt Decomposition with Persona Constraints
 *
 * Accepts a user's megaprompt, sends it to the LLM for task decomposition,
 * and validates the returned roles against the Persona Registry. Invalid
 * role IDs are auto-remapped to CORE-LOGIC-PLANNER as a safe fallback.
 *
 * Phase B1: The decomposition prompt now injects the full persona ID list,
 * forcing the LLM to select from registered personas instead of inventing
 * free-form role strings.
 */
export class SwarmPlanner {
    /**
     * Decomposes a user megaprompt into typed, persona-constrained AgentContracts.
     */
    public async decomposeMegaprompt(megaprompt: string, useJules: boolean = false): Promise<AgentContract[]> {
        vscode.window.showInformationMessage('Auto-Continue Swarm: Analyzing Megaprompt (auto-selecting best available model)...');
        const tasks = await this._decomposePrompt(megaprompt, useJules);

        if (tasks.length === 0) {
            vscode.window.showWarningMessage('Auto-Continue Swarm: Could not parse delegates. Please check your API key or local endpoint configuration.');
            return [];
        }

        return tasks.map(t => {
            const timestampIdentifier = new Date().toISOString().replace(/[:.]/g, '-') + `-${Math.floor(Math.random() * 1000)}`;

            // Validate and resolve the persona ID
            const personaId = this._resolvePersonaId(t.personaId);
            const persona = getPersona(personaId);

            return {
                threadId: timestampIdentifier,
                personaId,
                role: persona.displayName,
                taskDescription: t.description,
                allowedDirectories: t.allowedDirectories || persona.defaultAllowedDirectories,
                readOnlyDirectories: t.readOnlyDirectories || persona.defaultReadOnlyDirectories,
                targetHead: t.targetHead || persona.preferredHead,
                budgetLimit: undefined,
                localContextMax: 8192,
                scopeBox: t.scopeBox || {
                    allowed_files: [],
                    forbidden_directories: [],
                    max_actions: 5,
                    objective_exit_criteria: 'Task completed successfully.'
                }
            };
        });
    }

    /**
     * Validates a candidate persona ID against the registry.
     * Returns the candidate if valid, or falls back to CORE-LOGIC-PLANNER.
     */
    private _resolvePersonaId(candidate: string | undefined): PersonaId {
        if (candidate && isValidPersonaId(candidate)) {
            return candidate;
        }
        console.warn(`[SwarmPlanner] Invalid persona ID "${candidate}" — remapping to CORE-LOGIC-PLANNER.`);
        return 'CORE-LOGIC-PLANNER';
    }

    /**
     * Sends the megaprompt to the LLM with the full persona ID list
     * injected into the system instruction, constraining role selection.
     */
    private async _decomposePrompt(
        prompt: string,
        useJules: boolean
    ): Promise<Array<{
        personaId: string;
        description: string;
        allowedDirectories: string[];
        readOnlyDirectories: string[];
        targetHead: 'Antigravity UI' | 'Headless API' | 'Local AI' | 'GitHub Jules';
        scopeBox?: {
            allowed_files: string[];
            forbidden_directories: string[];
            max_actions: number;
            objective_exit_criteria: string;
        };
    }>> {
        const validIds = getAllPersonaIds().join(', ');

        const systemInstruction = `You are the Swarm Orchestrator Manager. Your job is to take a user's large feature request (Megaprompt) and break it down into distinct, specialized, non-overlapping tasks for Worker Agents.
You MUST output ONLY valid JSON format. No markdown blocks, no conversational text. Just the raw JSON array.

CRITICAL: You MUST assign each task a "personaId" from the following VALID PERSONA IDS ONLY:
${validIds}

If a task does not clearly map to a specific persona, use "CORE-LOGIC-PLANNER" as the default.

The JSON schema MUST be an array of objects matching this exact structure:
[
  {
    "personaId": "string (MUST be one of the valid persona IDs listed above)",
    "description": "string (Detailed, exhaustive instructions of what exactly this agent should do. MUST include ALL context from the prompt.)",
    "allowedDirectories": ["string (e.g., 'src/ui', 'styles/')"],
    "readOnlyDirectories": ["string (e.g., 'src/api/types.ts')"],
    "targetHead": "string (MUST BE EXACTLY ONE OF: 'Antigravity UI' OR 'Headless API' OR 'Local AI' OR 'GitHub Jules')",
    "scopeBox": {
      "allowed_files": ["string (Explicit file-level access ONLY, e.g., 'src/SyncEngine.ts')"],
      "forbidden_directories": ["string (Hard boundaries to stay out of, e.g., 'src/ui/', 'components/')"],
      "max_actions": "number (Action limits to prevent infinite loops, e.g., 5)",
      "objective_exit_criteria": "string (Clear text defining when the task is done)"
    }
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

            console.log(`[SwarmPlanner] Successfully decomposed Megaprompt into ${parsedTasks.length} tasks.`);
            return parsedTasks;
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : String(e);
            console.error(`[SwarmPlanner] Megaprompt Decomposition Failed: ${message}`);
        }

        return [];
    }
}
