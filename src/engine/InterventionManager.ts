import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { SessionTracker } from './SessionTracker';
import { ContractManager, AgentContract } from './ContractManager';
import { BudgetManager } from './BudgetManager';
import type { PersonaId } from './PersonaTypes';

/**
 * InterventionManager — Handles human-initiated scope changes.
 *
 * Why this exists: LLMs process text sequentially. Injecting contradictory
 * instructions into an active context causes hallucination and token bloat.
 * Instead, the operator halts the session, amends the Source of Truth
 * (knowledge docs, contracts, Scope Boxes), and the Orchestrator restarts
 * the agent on a clean context with the corrected instructions.
 *
 * Golden Rule: Never chat with the worker while it's holding a wrench.
 */

/** The two classes of human-initiated intervention. */
export type InterventionClass = 'HALT_AND_AMEND' | 'ARCHITECTURAL_SPIRE';

/** Request payload for initiating an intervention. */
export interface InterventionRequest {
    /** Which class of intervention the operator is initiating */
    class: InterventionClass;
    /** The session(s) to halt */
    targetSessionIds: string[];
    /** Human-readable reason for the intervention (persisted to lineage) */
    reason: string;
    /** For HALT_AND_AMEND: what was changed in the Source of Truth */
    amendment?: string;
    /** For ARCHITECTURAL_SPIRE: the new high-level objective */
    newObjective?: string;
}

/** Forensic record persisted to .antigravity/interventions/ */
export interface InterventionRecord {
    /** Unique ID for this intervention event */
    interventionId: string;
    /** Which class of intervention was triggered */
    class: InterventionClass;
    /** ISO timestamp of the intervention */
    timestamp: string;
    /** Human-readable reason provided by the operator */
    reason: string;
    /** Session IDs that were halted */
    targetSessionIds: string[];
    /** For HALT_AND_AMEND: the Source of Truth amendment */
    amendment?: string;
    /** For ARCHITECTURAL_SPIRE: the new high-level objective */
    newObjective?: string;
    /** Session IDs spawned as replacements (post-intervention) */
    replacementSessionIds: string[];
}

export class InterventionManager {
    private readonly _interventionsDir: string;

    constructor(
        private _sessionTracker: SessionTracker,
        private _contractManager: ContractManager,
        private _budgetManager: BudgetManager,
        private _workspaceRoot: string
    ) {
        this._interventionsDir = path.join(_workspaceRoot, '.antigravity', 'interventions');
        this._ensureDir(this._interventionsDir);
    }

    /**
     * Halts targeted sessions and initiates the appropriate intervention flow.
     * This is the single choke point for all human-triggered scope changes.
     */
    public async initiateIntervention(request: InterventionRequest): Promise<void> {
        console.log(`[InterventionManager] Initiating ${request.class}: ${request.reason}`);

        if (request.class === 'HALT_AND_AMEND') {
            await this._executeHaltAndAmend(request);
        } else if (request.class === 'ARCHITECTURAL_SPIRE') {
            await this._executeArchitecturalSpire(request);
        } else {
            console.error(`[InterventionManager] Unknown intervention class: ${request.class}`);
        }
    }

    /**
     * HALT_AND_AMEND flow:
     * 1. Freeze all targeted sessions via SessionTracker.haltSession().
     * 2. Log the amendment to the intervention lineage.
     * 3. Instruct the operator to edit the Source of Truth.
     * 4. Trigger a Wipe-and-Restart for each session with the
     *    amendment injected as an Anti-Pattern rule.
     */
    private async _executeHaltAndAmend(request: InterventionRequest): Promise<void> {
        // 1. Hard halt all targeted sessions
        for (const sessionId of request.targetSessionIds) {
            try {
                await this._sessionTracker.haltSession(sessionId, request.reason);
            } catch (e: any) {
                console.error(`[InterventionManager] Failed to halt session ${sessionId}: ${e.message}`);
            }
        }

        // 2. Persist intervention record
        const record = this._createRecord(request, []);
        this._persistRecord(record);

        // 3. Notify operator to edit the Source of Truth
        vscode.window.showInformationMessage(
            `[Antigravity] ${request.targetSessionIds.length} session(s) halted. ` +
            `Edit the Source of Truth (knowledge docs, contracts, Scope Boxes), ` +
            `then the agent will restart with corrected instructions.`,
            'OK'
        );

        // 4. Display the amendment that will be injected
        if (request.amendment) {
            console.log(`[InterventionManager] Amendment to inject: ${request.amendment}`);
        }
    }

    /**
     * ARCHITECTURAL_SPIRE flow:
     * 1. Freeze ALL active Executor sessions on the factory floor.
     * 2. Spawn an isolated SCOUT-EXPLORER session for brainstorming.
     * 3. Operator collaborates with the Scout in this "Spire."
     * 4. When complete, the old sessions are resolved as 'superseded'.
     */
    private async _executeArchitecturalSpire(request: InterventionRequest): Promise<void> {
        // 1. Freeze the entire factory floor
        const activeSessions = this._sessionTracker.getActiveSessions();
        const frozenIds: string[] = [];

        for (const session of activeSessions) {
            try {
                await this._sessionTracker.haltSession(
                    session.sessionId,
                    `ARCHITECTURAL_SPIRE: Floor frozen pending scope redesign. Reason: ${request.reason}`
                );
                frozenIds.push(session.sessionId);
            } catch (e: any) {
                console.error(`[InterventionManager] Failed to freeze session ${session.sessionId}: ${e.message}`);
            }
        }

        console.log(`[InterventionManager] Factory floor frozen: ${frozenIds.length} sessions halted.`);

        // 2. Spawn the Scout (the Spire)
        const spireContract: AgentContract = {
            threadId: `spire-${crypto.randomUUID().substring(0, 8)}`,
            personaId: 'SCOUT-EXPLORER' as PersonaId,
            role: 'SCOUT-EXPLORER',
            taskDescription: this._buildSpirePrompt(request.newObjective || request.reason),
            allowedDirectories: ['.agents', 'src'],
            readOnlyDirectories: ['.agents/knowledge'],
            targetHead: 'Antigravity UI'
        };

        this._contractManager.createContract(spireContract);
        this._budgetManager.initializeThread(
            spireContract.threadId, spireContract.role,
            spireContract.targetHead, null, 16384
        );

        // 3. Persist intervention record
        const record = this._createRecord(request, [spireContract.threadId]);
        record.targetSessionIds = frozenIds;
        this._persistRecord(record);

        // 4. Mark all frozen sessions as superseded
        for (const sessionId of frozenIds) {
            try {
                await this._sessionTracker.resolveSession(sessionId, 'superseded');
            } catch (e: any) {
                console.error(`[InterventionManager] Failed to supersede session ${sessionId}: ${e.message}`);
            }
        }

        vscode.window.showInformationMessage(
            `[Antigravity] Architectural Spire activated. ${frozenIds.length} session(s) superseded. ` +
            `A Scout brainstorming session has been spawned. Collaborate in the sidebar.`,
            'OK'
        );
    }

    /**
     * Builds the isolated brainstorming prompt for the Architectural Spire.
     * The Scout is explicitly told this is an open-ended design session,
     * not a strict execution task.
     */
    private _buildSpirePrompt(objective: string): string {
        return [
            '[ARCHITECTURAL SPIRE — Brainstorming Session]',
            '',
            'You are operating in an isolated brainstorming Spire.',
            'The factory floor has been frozen. Your objective is to explore,',
            'draft, and propose a new implementation plan for the following',
            'scope change requested by the operator:',
            '',
            `>>> ${objective} <<<`,
            '',
            'You may freely explore architectural options, test API boundaries,',
            'and draft a comprehensive implementation_plan.md.',
            'No Scope Box is enforced in this session — think broadly.',
            '',
            'When your plan is ready, save it to .agents/artifacts/implementation_plan.md.',
            'The Orchestrator will decompose it into fresh, scoped Executor contracts.'
        ].join('\n');
    }

    /** Creates an InterventionRecord with a fresh UUID and timestamp. */
    private _createRecord(request: InterventionRequest, replacementIds: string[]): InterventionRecord {
        return {
            interventionId: crypto.randomUUID(),
            class: request.class,
            timestamp: new Date().toISOString(),
            reason: request.reason,
            targetSessionIds: request.targetSessionIds,
            amendment: request.amendment,
            newObjective: request.newObjective,
            replacementSessionIds: replacementIds
        };
    }

    /** Writes an intervention record to disk as JSON for forensic lineage. */
    private _persistRecord(record: InterventionRecord): void {
        try {
            const filePath = path.join(this._interventionsDir, `${record.interventionId}.json`);
            fs.writeFileSync(filePath, JSON.stringify(record, null, 2), 'utf8');
            console.log(`[InterventionManager] Intervention record persisted: ${record.interventionId}`);
        } catch (e: any) {
            console.error(`[InterventionManager] Failed to persist intervention record: ${e.message}`);
        }
    }

    /** Ensures a directory exists, creating it if necessary. */
    private _ensureDir(dirPath: string): void {
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }
    }
}
