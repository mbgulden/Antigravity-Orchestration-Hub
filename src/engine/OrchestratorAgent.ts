import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { StateManager } from '../state/StateManager';
import { ContextTracker } from './ContextTracker';
import { ContractManager } from './ContractManager';
import { CDPHandler } from './CDPHandler';
import { SessionTracker } from './SessionTracker';
import type { SessionState } from './SessionTypes';
import type { PersonaId } from './PersonaTypes';
import { getPersona } from './PersonaRegistry';
import { StallDetector } from './StallDetector';
import { ContextExtractor, ExtractionResult } from './ContextExtractor';

/**
 * OrchestratorAgent — Autonomous Intelligence Layer
 *
 * Runs a 60-second background tick loop that evaluates session health
 * using the SessionTracker state machine. Replaces the legacy ad-hoc
 * _consecutiveStalls counter with deterministic, ID-based stall
 * detection and intervention triggering.
 *
 * Key design decisions:
 * - The tick loop iterates over active sessions, not contracts.
 *   Sessions own the lifecycle; contracts define boundaries.
 * - Token burn comparison uses ContextTracker.getCurrentTokenCount()
 *   as the "global pulse" — if tokens aren't moving, nothing is happening.
 * - Stall detection flows through SessionTracker.markStalled(), which
 *   handles the FSM transition (active → stalled at threshold >= 2).
 * - Intervention is a terminal escalation: freeze the session, then
 *   execute the Golden Path wipe as a recovery mechanism.
 */
export class OrchestratorAgent {
    private _interval: NodeJS.Timeout | null = null;

    /**
     * Tracks the last observed global token count.
     * Used to detect whether any progress occurred between ticks.
     */
    private _lastObservedTokens: number = 0;

    constructor(
        private _stateManager: StateManager,
        private _contextTracker: ContextTracker,
        private _contractManager: ContractManager,
        private _cdpHandler: CDPHandler,
        private _sessionTracker: SessionTracker
    ) {}

    /**
     * Starts the 60-second background tick loop.
     * Idempotent — calling start() twice does not create duplicate intervals.
     */
    public start(): void {
        if (this._interval) { return; }

        console.log('[OrchestratorAgent] Initiating Autonomous Intelligence Layer background loop (60s tick).');
        this._interval = setInterval(() => this.tick(), 60000);
    }

    /**
     * Stops the background tick loop and clears the interval.
     */
    public stop(): void {
        if (this._interval) {
            clearInterval(this._interval);
            this._interval = null;
        }
    }

    /**
     * Core tick — evaluates all active sessions for stalls and triggers
     * intervention when the state machine reaches threshold.
     *
     * Flow:
     * 1. Read current global token count from ContextTracker
     * 2. For each active session:
     *    a. Compare tokensBurned to global tokens — if unchanged, markStalled()
     *    b. If session transitions to 'stalled', check task.md heuristic
     *    c. If still stalled, triggerIntervention() and execute Golden Path wipe
     * 3. Run the 12-hour Jules proactive triage check
     */
    public async tick(): Promise<void> {
        if (!this._stateManager.isActive) { return; }

        const currentTokens = this._contextTracker.getCurrentTokenCount();
        const globalProgress = currentTokens !== this._lastObservedTokens;
        this._lastObservedTokens = currentTokens;

        // Evaluate all in-flight sessions
        const activeSessions = this._sessionTracker.getActiveSessions();

        for (const session of activeSessions) {
            await this._evaluateSession(session, currentTokens, globalProgress);
        }

        // Tier 2: Jules Suggested Task Crawling (12-hour intervals)
        this._executeJulesProactiveTriageCheck();
    }

    /**
     * Evaluates a single session for stall conditions and triggers
     * the appropriate state machine transitions.
     *
     * Why per-session instead of global:
     * - Multiple agents can be active simultaneously (Swarm mode).
     * - A stall in one agent should not contaminate another's FSM state.
     */
    private async _evaluateSession(
        session: SessionState,
        currentTokens: number,
        globalProgress: boolean
    ): Promise<void> {
        
        // 1. Run rigorous deterministic stall detection
        const stallResult = StallDetector.evaluate(session);

        if (stallResult.isStalled) {
            console.warn(
                `[OrchestratorAgent] Deterministic Stall Detected: ${stallResult.reason}. ` +
                `Freezing session ${session.sessionId}...`
            );

            // 2. Immediately trigger intervention (Freeze session so it stops polling/checking)
            await this._sessionTracker.triggerIntervention(session.sessionId);

            // 3. Do NOT inject a message back to the agent. Wait and run the Autopsy.
            let autopsyResult: ExtractionResult | undefined = undefined;
            try {
                console.log(`[OrchestratorAgent] Extracting anti-patterns from failed logic loop...`);
                autopsyResult = await ContextExtractor.performAutopsy(stallResult.stalledTurns);
            } catch (e: unknown) {
                const message = e instanceof Error ? e.message : String(e);
                console.error(`[OrchestratorAgent] Autopsy crashed: ${message}. Agent contract will terminate unconditionally.`);
            }

            // 4. Wipe the context and resurrect on the Hot Path
            await this.triggerWipeAndRestart(session.agentRole as PersonaId, session.sessionId, autopsyResult);
            return;
        }

        // If no global progress occurred but the threshold IS NOT MET YET, mark a single stall tick mathematically
        if (!globalProgress) {
            await this._sessionTracker.markStalled(session.sessionId);
        } else {
            // Progress detected — reset stall ticks
            await this._sessionTracker.recordAction(session.sessionId, {
                tick: Math.floor(Date.now() / 60000),
                timestamp: Date.now(),
                action: 'tick_progress',
                target: 'global',
                result: 'success',
            }, currentTokens);
        }
    }

    /**
     * Checks the task.md file for a simple completion heuristic.
     * If no unchecked (`[ ]`) or in-progress (`[/]`) items remain,
     * the task is considered complete.
     *
     * @returns true if the task appears fully completed.
     */
    private async _isTaskCompleteByHeuristic(): Promise<boolean> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) { return false; }

        const taskPath = path.join(workspaceFolders[0].uri.fsPath, '.agents', 'artifacts', 'task.md');
        try {
            const content = await fs.promises.readFile(taskPath, 'utf8');
            return !content.includes('[ ]') && !content.includes('[/]');
        } catch {
            // File doesn't exist or can't be read — not an error, just no heuristic data
            return false;
        }
    }

    private _lastJulesSync: number = 0;

    /**
     * 12-hour background check for Jules suggested task triage.
     * Scaffolding for future Jules API integration.
     */
    private async _executeJulesProactiveTriageCheck(): Promise<void> {
        const now = Date.now();
        if (now - this._lastJulesSync > 12 * 60 * 60 * 1000) {
            this._lastJulesSync = now;
            console.log('[OrchestratorAgent] 12-hour Ticker: Initiating Jules Proactive Triage crawler...');
            this._stateManager.incrementStat('files');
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

        const persona = getPersona('SEC-OPS-AUDITOR');
        const securityPrompt = `
${persona.systemPrompt}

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

        await this._cdpHandler.injectPrompt(`[JULES WORKFLOW 4: SEC-OPS AUDIT]\n${securityPrompt}`);
    }

    /**
     * Executes the Golden Path Course Correction (Phase C).
     * Resets the session context and places the agent directly onto the solution path.
     * Marks the failed session as resolved with 'failed' outcome.
     *
     * @param agentRole - The role label for logging and prompt injection.
     * @param sessionId - Optional session ID to resolve as failed after the wipe.
     */
    public async triggerWipeAndRestart(agentRole: PersonaId, sessionId?: string, autopsy?: ExtractionResult): Promise<void> {
        console.warn(`[OrchestratorAgent] Course correcting '${agentRole}'. Initiating Phase C2: Wipe and Restart...`);

        // 1. Open a fresh conversation in the Antigravity IDE
        await this._cdpHandler.createNewConversation();

        // Let the DOM swap panels (1500ms safety buffer)
        await new Promise(resolve => setTimeout(resolve, 1500));

        // 2. Reset the telemetry token tracking to zero
        this._contextTracker.resetContext();

        // 3. Inject the Anti-Pattern Directive natively onto the hot path
        let goldenPathPrompt = "";
        
        if (autopsy) {
            goldenPathPrompt = `[CRITICAL SYSTEM RESTART MEMORY]\n` +
                               `You are picking up an in-progress task. A previous worker encountered a critical failure. ` +
                               `You must read the following Anti-Pattern and NEVER repeat it:\n` +
                               `>>> ${autopsy.antiPatternRule} <<<\n\n` +
                               `Resume execution at: ${autopsy.nextStepRecommendation}`;
        } else {
            // Fallback if extraction crashed
            goldenPathPrompt = `[SYSTEM: COURSE CORRECTION — ACTIVE]\n\n` +
                               `The Antigravity Orchestrator has course-corrected this session. ` +
                               `Focus exclusively on the most direct, proven path to completion.`;
        }

        await this._cdpHandler.injectPrompt(goldenPathPrompt);

        // 4. Mark the failed session as terminal
        if (sessionId) {
            try {
                await this._sessionTracker.resolveSession(sessionId, 'failed');
                console.log(`[OrchestratorAgent] Session ${sessionId} resolved as 'failed' after Golden Path wipe.`);
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : String(err);
                console.error(`[OrchestratorAgent] Failed to resolve session ${sessionId}: ${message}`);
            }
        }

        console.log(`[OrchestratorAgent] Phase C complete. '${agentRole}' placed onto the Golden Path.`);
    }
}
