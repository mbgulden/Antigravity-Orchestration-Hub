import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import type { PersonaId } from './PersonaTypes';
import { getPersona, isValidPersonaId } from './PersonaRegistry';
import { KnowledgeIndexer } from './KnowledgeIndexer';

/**
 * The restrictive boundaries in which a Swarm Worker is allowed to operate.
 * Phase B3 integration: Extends explicit file-level and directory restrictions.
 */
export interface ScopeBox {
    allowed_files: string[];
    forbidden_directories: string[];
    max_actions: number;
    objective_exit_criteria: string;
}

/**
 * Defines the strict contract boundaries for a Worker Agent in the Swarm.
 *
 * The `personaId` field links to the Persona Registry for system prompt
 * injection. The `role` field is kept as a human-readable display name
 * (populated from PersonaDefinition.displayName) for backward compatibility
 * with dashboard UIs and log output.
 */
export interface AgentContract {
    /** Unique thread identifier for this contract */
    threadId: string;
    /** Typed persona identifier from the Persona Registry */
    personaId: PersonaId;
    /** Human-readable role name (from PersonaDefinition.displayName) */
    role: string;
    /** The full task description assigned to this agent */
    taskDescription: string;
    /** Directories the agent is allowed to modify */
    allowedDirectories: string[];
    /** Directories the agent may read but not modify */
    readOnlyDirectories: string[];
    /** Execution target head */
    targetHead: 'Antigravity UI' | 'Headless API' | 'Local AI' | 'GitHub Jules';
    /** Optional cloud API token budget limit */
    budgetLimit?: number;
    /** Maximum local context window for this thread */
    localContextMax?: number;
    status?: 'active' | 'completed' | 'failed';
    /** B3 Target constraints */
    scopeBox?: ScopeBox;
    /** C2 Wipe and Restart Extracted Rules */
    antiPatternRule?: string;
    restartRecommendation?: string;
}

/**
 * Handles the creation, retrieval, and enforcement prompts for Agent Contracts.
 * Contracts define the strict boundaries for a Worker Agent in the Swarm.
 *
 * Phase B1 integration: The enforcement prompt now injects the persona's
 * full system prompt from the Persona Registry, replacing generic role strings
 * with production-quality, scoped instructions with HARD RESTRICTIONS.
 */
export class ContractManager {
    private readonly CONTRACTS_DIR = '.antigravity/contracts';
    private _workspaceRoot: string | undefined;

    constructor() {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders && workspaceFolders.length > 0) {
            this._workspaceRoot = workspaceFolders[0].uri.fsPath;
            this._ensureContractsDirExists();
        }
    }

    private _getContractsDirPath(): string | null {
        if (!this._workspaceRoot) { return null; }
        return path.join(this._workspaceRoot, this.CONTRACTS_DIR);
    }

    private _ensureContractsDirExists(): void {
        const dir = this._getContractsDirPath();
        if (!dir) { return; }

        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }

    /**
     * Writes a new contract for a worker agent.
     * Persists the agent's boundaries and objectives to disk to ensure they are available to the orchestrator across restarts and system crashes.
     *
     * @param contract The complete configuration object defining the worker's scope and persona.
     */
    public createContract(contract: AgentContract): void {
        const dir = this._getContractsDirPath();
        if (!dir) { return; }

        const contractPath = path.join(dir, `${contract.threadId}.json`);
        fs.writeFileSync(contractPath, JSON.stringify(contract, null, 2), 'utf8');
    }

    /**
     * Retrieves an existing contract for a worker agent.
     * Required by the system at runtime to validate an agent's current boundaries and ensure they haven't been maliciously altered in memory.
     *
     * @param threadId The unique thread identifier associated with the contract.
     * @returns The parsed AgentContract if it exists on disk, or null if the file is missing or corrupted.
     */
    public getContract(threadId: string): AgentContract | null {
        const dir = this._getContractsDirPath();
        if (!dir) { return null; }

        const contractPath = path.join(dir, `${threadId}.json`);
        if (!fs.existsSync(contractPath)) { return null; }

        try {
            const content = fs.readFileSync(contractPath, 'utf8');
            return JSON.parse(content) as AgentContract;
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : String(e);
            console.error(`[ContractManager] Failed to read contract for ${threadId}: ${message}`);
            return null;
        }
    }

    /**
     * Retrieves all contracts in the directory.
     * Used by the Orchestrator to monitor all active workers and ensure system-wide resource boundaries (like total budget limits) are maintained.
     *
     * @returns An array of all currently active AgentContracts found on disk.
     */
    public getAllContracts(): AgentContract[] {
        const dir = this._getContractsDirPath();
        if (!dir || !fs.existsSync(dir)) return [];

        const contracts: AgentContract[] = [];
        const files = fs.readdirSync(dir);
        for (const file of files) {
            if (file.endsWith('.json')) {
                try {
                    const content = fs.readFileSync(path.join(dir, file), 'utf8');
                    const contract = JSON.parse(content) as AgentContract;
                    contracts.push(contract);
                } catch (e) {
                    console.error(`[ContractManager] Failed to read contract file ${file}`, e);
                }
            }
        }
        return contracts;
    }

    /**
     * Deletes a contract once a worker has completed its task.
     * Acts as the formal teardown signal to the Orchestrator that the worker's thread can be safely terminated and its resources reclaimed.
     *
     * @param threadId The unique thread identifier associated with the contract to delete.
     */
    public resolveContract(threadId: string): void {
        const dir = this._getContractsDirPath();
        if (!dir) { return; }

        const contractPath = path.join(dir, `${threadId}.json`);
        if (fs.existsSync(contractPath)) {
            fs.unlinkSync(contractPath);
        }
    }

    /**
     * Generates the strict system prompt override to enforce contract boundaries.
     *
     * Phase B1: Now injects the persona's full system prompt (including HARD
     * RESTRICTIONS) from the Persona Registry, giving every agent a
     * production-grade, scoped identity instead of a generic role string.
     * This ensures the LLM intrinsically understands and respects its specific domain limits and access controls before evaluating any user input.
     *
     * @param contract The agent's contract containing allowed directories, persona, and task details.
     * @returns The generated system prompt string, formatted with all required constraints and context.
     */
    public generateEnforcementPrompt(contract: AgentContract): string {
        let prompt = `[SYSTEM OVERRIDE: SWARM CONTRACT ENFORCEMENT]\n\n`;

        if (contract.antiPatternRule) {
            prompt += `[CRITICAL SYSTEM RESTART MEMORY]\n`;
            prompt += `You are picking up an in-progress task. A previous worker encountered a critical failure.\n`;
            prompt += `You must read the following Anti-Pattern and NEVER repeat it:\n`;
            prompt += `>>> ${contract.antiPatternRule} <<<\n\n`;
            
            if (contract.restartRecommendation) {
                prompt += `Resume execution at: ${contract.restartRecommendation}\n\n`;
            }
        }

        // Inject the persona's full system prompt if valid
        if (isValidPersonaId(contract.personaId)) {
            const persona = getPersona(contract.personaId);
            prompt += `[PERSONA: ${persona.displayName}]\n`;
            prompt += `${persona.systemPrompt}\n\n`;
        }

        prompt += `\n[HITCHHIKER'S GUIDE]\n`;
        prompt += `The following structural guides and architectures are available to you in the system index:\n`;
        
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
        if (workspaceRoot) {
            const index = KnowledgeIndexer.generateIndex(workspaceRoot);
            if (index.entries.length > 0) {
                index.entries.forEach(e => {
                    prompt += `- path: \`"${e.relativePath}"\` | size: ~${e.wordCount} words\n  desc: ${e.description}\n`;
                });
            } else {
                prompt += `- No specific knowledge documents are indexed for this workspace.\n`;
            }
        } else {
            prompt += `- Index unavailable (no active workspace).\n`;
        }

        prompt += `\n**Knowledge Retrieval Protocol:**\n`;
        prompt += `Do not operate on assumptions regarding architecture, deployment, or infrastructure. Consult the [HITCHHIKER'S GUIDE] index above. If your task overlaps with an entry in the index, you MUST fetch the document via \`read_knowledge_document\` before executing any edits or terminal commands.\n\n`;

        prompt += `You are operating as a specialized WORKER AGENT within a larger Swarm.\n`;
        prompt += `ROLE: ${contract.role}\n`;
        prompt += `TASK: ${contract.taskDescription}\n\n`;

        prompt += `--- HARD CONSTRAINTS ---\n`;
        prompt += `1. RESTRICTED SCOPE: You are only permitted to edit files within the following directories:\n`;
        contract.allowedDirectories.forEach(dir => prompt += `   - ${dir}\n`);

        if (contract.readOnlyDirectories.length > 0) {
            prompt += `\n2. READ-ONLY SCOPE: You may refer to files in these directories for context, but MUST NOT edit them:\n`;
            contract.readOnlyDirectories.forEach(dir => prompt += `   - ${dir}\n`);
        }

        prompt += `\n3. MUTEX LOCKS: The workspace is shared. You MUST check out files before editing. Run \`node .antigravity/swarm.js lock <filepath> ${contract.threadId}\` in your terminal. If it fails, another agent is editing it. Wait and try again.\n`;
        prompt += `   When finished with a file, you MUST release the lock via \`node .antigravity/swarm.js unlock <filepath> ${contract.threadId}\`.\n`;

        prompt += `\n4. TASK COMPLETION: As your VERY LAST ACTION before stopping, you MUST execute a terminal command to delete your own contract file to signal to the Orchestrator that you are done. Run: \`rm .antigravity/contracts/${contract.threadId}.json\` (or \`del .antigravity\\contracts\\${contract.threadId}.json\` on Windows).\n`;

        prompt += `\nViolation of these constraints will result in immediate termination of this thread.\n`;
        prompt += `[END OVERRIDE]\n`;

        return prompt;
    }}
