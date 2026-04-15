import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { HandoffProtocol } from './HandoffProtocol';
import { ContractManager, AgentContract } from './ContractManager';
import { SwarmLockManager } from './SwarmLockManager';
import { SWARM_CLI_SCRIPT } from './SwarmCLI';
import { BoltOnRegistry } from '../boltons/BoltOnRegistry';
import { BudgetManager } from './BudgetManager';
import { ZeroTrustValidator } from '../security/ZeroTrustValidator';
import { SwarmPlanner } from './SwarmPlanner';
import { HeadlessExecutor } from './HeadlessExecutor';
import { LocalExecutor } from './LocalExecutor';
import { UiQueueProcessor } from './UiQueueProcessor';
import { JulesExecutor } from './JulesExecutor';
import { SessionTracker } from './SessionTracker';
import { ScoutCriticOrchestrator } from './ScoutCriticOrchestrator';

/**
 * SwarmOrchestrator — Multi-Agent Task Decomposition & Routing
 *
 * Accepts megaprompts, decomposes them into AgentContracts, and routes
 * each contract to the appropriate execution domain (Headless, Local,
 * Jules, or Antigravity UI queue).
 *
 * Phase A integration: Every spawned delegate now gets a tracked
 * SessionState via SessionTracker.createSession(). This enables
 * the OrchestratorAgent's tick loop to detect stalls and trigger
 * interventions on a per-session basis.
 */
export class SwarmOrchestrator {
    private _contractManager: ContractManager;
    private _budgetManager: BudgetManager;
    private _sessionTracker: SessionTracker;
    private _planner: SwarmPlanner;
    private _headlessExecutor: HeadlessExecutor;
    private _localExecutor: LocalExecutor;
    private _uiProcessor: UiQueueProcessor;
    private _julesExecutor: JulesExecutor;
    private _scoutCriticOrchestrator: ScoutCriticOrchestrator;

    constructor(
        handoffProtocol: HandoffProtocol,
        contractManager: ContractManager,
        lockManager: SwarmLockManager,  // Kept for signature compatibility for existing instantiation
        boltOnRegistry: BoltOnRegistry,
        budgetManager: BudgetManager,
        sessionTracker: SessionTracker,
        zeroTrustValidator?: ZeroTrustValidator
    ) {
        this._contractManager = contractManager;
        this._budgetManager = budgetManager;
        this._sessionTracker = sessionTracker;

        // Initialize distinct domain executors
        this._planner = new SwarmPlanner();
        this._headlessExecutor = new HeadlessExecutor(contractManager, boltOnRegistry, budgetManager, zeroTrustValidator);
        this._localExecutor = new LocalExecutor(contractManager, budgetManager);
        this._julesExecutor = new JulesExecutor(contractManager, budgetManager);
        this._uiProcessor = new UiQueueProcessor(handoffProtocol, contractManager, budgetManager);
        this._scoutCriticOrchestrator = new ScoutCriticOrchestrator(contractManager, sessionTracker, this._julesExecutor, this._uiProcessor);
    }

    /**
     * Accepts a user's megaprompt and returns the parsed AgentContracts for UI review.
     */
    public async decomposeMegaprompt(megaprompt: string, useJules: boolean = false): Promise<AgentContract[]> {
        return this._planner.decomposeMegaprompt(megaprompt, useJules);
    }

    /**
     * Instantly decomposes and launches a Megaprompt completely headless from the background Queue.
     */
    public async dispatchHeadlessMegaprompt(megaprompt: string, useJules: boolean = false): Promise<void> {
        vscode.window.showInformationMessage("Antigravity Swarm: Received Dashboard Megaprompt. Decomposing background plan...");
        try {
            const contracts = await this.decomposeMegaprompt(megaprompt, useJules);
            await this.spawnDelegatesFromContracts(contracts);
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : String(e);
            vscode.window.showErrorMessage(`Swarm Headless Dispatch Failed: ${message}`);
        }
    }

    /**
     * Accepts a list of confirmed AgentContracts and routes them to their execution domains.
     *
     * Phase A integration: Each contract gets a corresponding SessionState
     * created via SessionTracker. This links the contract's threadId to a
     * session that the OrchestratorAgent can monitor for stalls.
     */
    public async spawnDelegatesFromContracts(contracts: AgentContract[]): Promise<void> {
        this._provisionSwarmCLI();

        vscode.window.showInformationMessage(`Auto-Continue Swarm: Provisioning ${contracts.length} Worker Agents...`);

        // Intercept Scout missions first
        const scoutContracts = contracts.filter(c => c.personaId === 'SCOUT-EXPLORER');
        const regularContracts = contracts.filter(c => c.personaId !== 'SCOUT-EXPLORER');

        for (const scoutContract of scoutContracts) {
            this._budgetManager.initializeThread(
                scoutContract.threadId,
                scoutContract.role,
                scoutContract.targetHead,
                scoutContract.budgetLimit || null,
                scoutContract.localContextMax || 8192
            );
            this._contractManager.createContract(scoutContract);
            this._sessionTracker.createSession(scoutContract.threadId, scoutContract.personaId).catch(err => {
                console.error(`[SwarmOrchestrator] Failed to create session for scout ${scoutContract.threadId}: ${String(err)}`);
            });
            
            this._scoutCriticOrchestrator.dispatchScoutMission(scoutContract).catch((e: unknown) => {
                console.error(`[ScoutCritic] Scout mission failed for ${scoutContract.threadId}:`, e);
                this._resolveSessionAsFailed(scoutContract.threadId);
            });
        }

        // Segregate by head for regular contracts
        const antigravityQueue = regularContracts.filter(c => c.targetHead === 'Antigravity UI');
        const headlessSwarm = regularContracts.filter(c => c.targetHead === 'Headless API');
        const localSwarm = regularContracts.filter(c => c.targetHead === 'Local AI');
        const julesSwarm = regularContracts.filter(c => c.targetHead === 'GitHub Jules');

        // 1. Process Headless, Local AI, & Jules concurrently in the background (fire and forget)
        for (const contract of [...headlessSwarm, ...localSwarm, ...julesSwarm]) {
            this._budgetManager.initializeThread(
                contract.threadId,
                contract.role,
                contract.targetHead,
                contract.budgetLimit || null,
                contract.localContextMax || 8192
            );

            this._contractManager.createContract(contract);

            // Phase A: Initialize session tracking for this agent
            this._sessionTracker.createSession(contract.threadId, contract.personaId).catch(
                (err: unknown) => {
                    const msg = err instanceof Error ? err.message : String(err);
                    console.error(`[SwarmOrchestrator] Failed to create session for ${contract.threadId}: ${msg}`);
                }
            );

            if (contract.targetHead === 'Headless API') {
                this._headlessExecutor.execute(contract).catch((e: unknown) => {
                    const msg = e instanceof Error ? e.message : String(e);
                    console.error(`[Headless API] Error in thread ${contract.threadId}:`, e);
                    vscode.window.showErrorMessage(`[Headless API Error] ${contract.role}: ${msg}`);
                    this._resolveSessionAsFailed(contract.threadId);
                });
            } else if (contract.targetHead === 'Local AI') {
                this._localExecutor.execute(contract).catch((e: unknown) => {
                    const msg = e instanceof Error ? e.message : String(e);
                    console.error(`[Local AI] Error in thread ${contract.threadId}:`, e);
                    vscode.window.showErrorMessage(`[Local AI Error] ${contract.role}: ${msg}`);
                    this._resolveSessionAsFailed(contract.threadId);
                });
            } else if (contract.targetHead === 'GitHub Jules') {
                this._julesExecutor.execute(contract).catch((e: unknown) => {
                    console.error(`[GitHub Jules] Error in thread ${contract.threadId}:`, e);
                    this._resolveSessionAsFailed(contract.threadId);
                });
            }
        }

        // 2. Queue Antigravity UI tasks sequentially so the sidebar doesn't bleed
        if (antigravityQueue.length > 0) {
            vscode.window.showInformationMessage(`Auto-Continue Swarm: Queued ${antigravityQueue.length} tasks for Antigravity UI.`);

            // Initialize sessions for UI-queued agents too
            for (const contract of antigravityQueue) {
                this._sessionTracker.createSession(contract.threadId, contract.personaId).catch(
                    (err: unknown) => {
                        const msg = err instanceof Error ? err.message : String(err);
                        console.error(`[SwarmOrchestrator] Failed to create session for ${contract.threadId}: ${msg}`);
                    }
                );
            }

            this._uiProcessor.processQueue(antigravityQueue);
        }

        vscode.window.showInformationMessage('Auto-Continue Swarm: Routing complete.');
    }

    /**
     * Resolves a session as failed by looking up the contract's thread ID.
     * Fire-and-forget — errors are logged but do not propagate.
     */
    private _resolveSessionAsFailed(contractThreadId: string): void {
        const session = this._sessionTracker.getSessionByContract(contractThreadId);
        if (session) {
            this._sessionTracker.resolveSession(session.sessionId, 'failed').catch(
                (err: unknown) => {
                    const msg = err instanceof Error ? err.message : String(err);
                    console.error(`[SwarmOrchestrator] Failed to resolve session for ${contractThreadId}: ${msg}`);
                }
            );
        }
    }

    /**
     * Deploys the node-based CLI script that agents can use to acquire Mutex locks.
     */
    private _provisionSwarmCLI(): void {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) { return; }

        const binDir = path.join(workspaceFolders[0].uri.fsPath, '.antigravity');
        if (!fs.existsSync(binDir)) {
            fs.mkdirSync(binDir, { recursive: true });
        }

        const scriptPath = path.join(binDir, 'swarm.js');
        // Always overwrite to ensure it has the latest CLI code
        fs.writeFileSync(scriptPath, SWARM_CLI_SCRIPT, { encoding: 'utf8', mode: 0o755 });
    }
}
