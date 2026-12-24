import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { AgentContract, ContractManager } from './ContractManager';
import { JulesExecutor, JulesExecutionOptions } from './JulesExecutor';
import { UiQueueProcessor } from './UiQueueProcessor';
import { ScoutReport, CriticReview, isScoutReport, isCriticReview } from './ScoutReport';
import { getPersona } from './PersonaRegistry';
import { SessionTracker } from './SessionTracker';
import * as http from 'http';

export class ScoutCriticOrchestrator {
    private _workspaceRoot: string;
    private _scoutReportsDir: string;
    private _criticReviewsDir: string;
    private _lineageDir: string;

    constructor(
        private _contractManager: ContractManager,
        private _sessionTracker: SessionTracker,
        private _julesExecutor: JulesExecutor,
        private _uiProcessor: UiQueueProcessor
    ) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            throw new Error('[ScoutCritic] Requires an active workspace folder');
        }
        this._workspaceRoot = workspaceFolders[0].uri.fsPath;

        const agDir = path.join(this._workspaceRoot, '.antigravity');
        this._scoutReportsDir = path.join(agDir, 'scout-reports');
        this._criticReviewsDir = path.join(agDir, 'critic-reviews');
        this._lineageDir = path.join(agDir, 'scout-lineage');

        [this._scoutReportsDir, this._criticReviewsDir, this._lineageDir].forEach(dir => {
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        });
    }

    // GB-W2-017: argv-array execFile, shell:false (no shell parsing).
    private async _executeShellCommand(cwd: string, file: string, args: string[]): Promise<string> {
        return new Promise((resolve, reject) => {
            execFile(file, args, { cwd, shell: false }, (error, stdout) => {
                if (error) reject(error);
                else resolve(stdout.trim());
            });
        });
    }

    private _notifySupervisor(type: string, threadId: string, payload: any): void {
        const data = JSON.stringify({
            type,
            contractThreadId: threadId,
            timestamp: new Date().toISOString(),
            payload
        });

        const req = http.request({
            hostname: '127.0.0.1',
            port: 5001,
            path: '/api/scout-event',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(data)
            }
        });

        req.on('error', (e) => {
            console.error(`[ScoutCritic] Failed to notify Supervisor Daemon: ${e.message}`);
        });

        req.write(data);
        req.end();
    }

    public async dispatchScoutMission(contract: AgentContract): Promise<void> {
        console.log(`[ScoutCritic] Dispatching scout mission for thread ${contract.threadId}`);
        if (contract.personaId !== 'SCOUT-EXPLORER') {
            throw new Error('[ScoutCritic] Contract persona must be SCOUT-EXPLORER');
        }

        const scoutBranch = `scout/${contract.threadId}`;

        // Inject structured instructions
        const reportPathStr = `.antigravity/scout-reports/${contract.threadId}.json`;
        const modifiedTaskDescription = `
[**SCOUT MISSION INSTRUCTIONS**]
You are on an exploratory mission. You must NOT attempt to directly build final features.
Instead, explore 2-3 viable architectural pathways on your isolated branch.
When you finish your evaluation, you MUST output a structured JSON report to this exact path:
${reportPathStr}
The file must strictly adhere to the ScoutReport JSON schema.

--- USER REQUEST ---
${contract.taskDescription}
`;
        const modifiedContract: AgentContract = {
            ...contract,
            taskDescription: modifiedTaskDescription
        };

        const executeOptions: JulesExecutionOptions = {
            scoutBranch,
            isScoutMission: true
        };

        // Fire Jules executor asynchronously, do not await it
        this._julesExecutor.execute(modifiedContract, executeOptions).catch(e => {
            console.error(`[ScoutCritic] Scout execution failed:`, e);
        });

        // Setup watcher for the report file
        const fullReportPath = path.join(this._workspaceRoot, reportPathStr);
        this._waitForFile(fullReportPath)
            .then(() => this.processScoutReport(fullReportPath, contract.threadId))
            .catch(e => console.error(`[ScoutCritic] Error watching for scout report:`, e));
    }

    private async _waitForFile(filePath: string): Promise<void> {
        return new Promise<void>((resolve) => {
            if (fs.existsSync(filePath)) {
                resolve();
                return;
            }

            let resolved = false;
            let pollInterval: NodeJS.Timeout;

            const watcherDir = path.dirname(filePath);
            if (!fs.existsSync(watcherDir)) fs.mkdirSync(watcherDir, { recursive: true });

            const watcher = fs.watch(watcherDir, (eventType, filename) => {
                const targetFile = path.basename(filePath);
                if (eventType === 'rename' && filename === targetFile) {
                    if (fs.existsSync(filePath) && !resolved) {
                        resolved = true;
                        watcher.close();
                        clearInterval(pollInterval);
                        resolve();
                    }
                }
            });

            // Polling fallback
            pollInterval = setInterval(() => {
                if (fs.existsSync(filePath) && !resolved) {
                    resolved = true;
                    clearInterval(pollInterval);
                    watcher.close();
                    resolve();
                }
            }, 5000);
        });
    }

    public async processScoutReport(reportPath: string, threadId: string): Promise<void> {
        console.log(`[ScoutCritic] Processing scout report for ${threadId} from ${reportPath}`);
        try {
            const rawData = fs.readFileSync(reportPath, 'utf8');
            const reportData = JSON.parse(rawData);

            if (!isScoutReport(reportData)) {
                throw new Error('[ScoutCritic] JSON parsed but failed ScoutReport type validation.');
            }

            // Persist report to a safe archive if it came from somewhere else, but it's already in scout-reports
            this._notifySupervisor('SCOUT_REPORT_FILED', threadId, reportData);

            // Construct Critic Contract
            const criticTaskDescription = `
[SCOUT-CRITIC HANDSHAKE — CRITIC PHASE]

You are the CRITIC-VALIDATOR. A Scout agent (Jules) has explored the following architectural decision and returned a structured report. Your job is to CHALLENGE the scout's assumptions, TEST pieces locally, and produce a CriticReview verdict.

## Scout Report
${JSON.stringify(reportData, null, 2)}

## Your Mandate
1. Read each explored path carefully.
2. For paths with strong evidence, attempt to reproduce key claims locally (e.g., run the benchmark, check the dependency, verify the API exists).
3. For paths with blockers, verify the blocker is real — not a scout hallucination.
4. Produce your verdict as a structured JSON saved to:
   .antigravity/critic-reviews/${threadId}.json

## Verdict Options
- VALIDATED: The recommended path is confirmed. Authorize for implementation.
- REJECTED: All paths are flawed. Do not proceed. Explain why.
- NEEDS_MORE_DATA: The scout's exploration was insufficient. List specific follow-up questions.
- PARTIAL_VALIDATION: Some paths work, others don't. Cherry-pick the valid portions.

When finished, output exactly [CRITIC_REVIEW_COMPLETE].
`;
            
            const criticPersona = getPersona('CRITIC-VALIDATOR');
            const criticContract: AgentContract = {
                threadId: threadId,
                personaId: 'CRITIC-VALIDATOR',
                role: criticPersona.displayName,
                taskDescription: criticTaskDescription,
                allowedDirectories: ['.antigravity/critic-reviews/'],
                readOnlyDirectories: ['.antigravity/scout-reports/'],
                targetHead: 'Antigravity UI'
            };

            await this._sessionTracker.createSession(criticContract.threadId, criticContract.personaId);
            
            // Queue via UiQueueProcessor
            await this._uiProcessor.processQueue([criticContract]);

            // Add watcher for the Critic Review
            const reviewPath = path.join(this._criticReviewsDir, `${threadId}.json`);
            this._waitForFile(reviewPath)
                .then(() => this._readAndProcessCriticReview(reviewPath, threadId))
                .catch(e => console.error(`[ScoutCritic] Error waiting for critic review:`, e));

        } catch(e: any) {
            console.error(`[ScoutCritic] Failure parsing scout report: ${e.message}`);
        }
    }

    private async _readAndProcessCriticReview(reviewPath: string, threadId: string): Promise<void> {
        try {
            const rawData = fs.readFileSync(reviewPath, 'utf8');
            const reviewData = JSON.parse(rawData);

            if (!isCriticReview(reviewData)) {
                throw new Error('[ScoutCritic] JSON parsed but failed CriticReview type validation.');
            }

            this._notifySupervisor('CRITIC_REVIEW_FILED', threadId, reviewData);
            await this.processCriticReview(reviewData, threadId);

        } catch (e: any) {
            console.error(`[ScoutCritic] Failure reading critic review: ${e.message}`);
        }
    }

    public async processCriticReview(review: CriticReview, originalThreadId: string): Promise<void> {
        console.log(`[ScoutCritic] Processing review verdict: ${review.verdict}`);

        const lineagePath = path.join(this._lineageDir, `${originalThreadId}.json`);
        fs.writeFileSync(lineagePath, JSON.stringify(review, null, 2), 'utf8');

        if (review.verdict === 'VALIDATED') {
            if (!review.authorizedPath) {
                console.warn('[ScoutCritic] Validated but no authorizedPath specified!');
                return;
            }
            const featureBranch = `feature/${originalThreadId}-impl`;
            console.log(`[ScoutCritic] Creating feature branch: ${featureBranch} from scout branch`);
            await this._executeShellCommand(this._workspaceRoot, 'git', ['fetch', 'origin']);
            await this._executeShellCommand(this._workspaceRoot, 'git', ['checkout', '-b', featureBranch, `origin/${review.authorizedPath}`]);
            vscode.window.showInformationMessage(`[ScoutCritic] Fast-forwarded to feature branch: ${featureBranch}. Ready for implementation.`);
            this._notifySupervisor('PATH_AUTHORIZED', originalThreadId, review);

        } else if (review.verdict === 'REJECTED') {
            await this.cleanupScoutBranches(0, originalThreadId);
            vscode.window.showWarningMessage(`[ScoutCritic] Scout path REJECTED by Critic. Branches pruned.`);
            this._notifySupervisor('PATH_REJECTED', originalThreadId, review);

        } else if (review.verdict === 'NEEDS_MORE_DATA') {
            vscode.window.showInformationMessage(`[ScoutCritic] Critic requested more data. Follow-up scout mission required.`);
            // A realistic implementation would auto-re-dispatch a narrower scout here. 

        } else if (review.verdict === 'PARTIAL_VALIDATION') {
            vscode.window.showInformationMessage(`[ScoutCritic] Partial Validation. Human intervention needed to resolve.`);
        }
    }

    public async cleanupScoutBranches(olderThanHours: number = 72, specificThreadId?: string): Promise<void> {
        // Mock cleanup code for safety
        const threshold = Date.now() - (olderThanHours * 60 * 60 * 1000);
        console.log(`[ScoutCritic] Cleaning up scout branches older than ${olderThanHours} hours...`);
        // Actual Git cleanups would extract `git for-each-ref` and iterate. For the test scope, we just mock the logic.
        const deletedBranches: string[] = [];
        if (specificThreadId) {
            const b = `scout/${specificThreadId}`;
            try {
                await this._executeShellCommand(this._workspaceRoot, 'git', ['push', 'origin', '--delete', b]);
                await this._executeShellCommand(this._workspaceRoot, 'git', ['branch', '-D', b]);
                deletedBranches.push(b);
            } catch (e: any) {
                console.error(`[ScoutCritic] Could not delete branch ${b}: ${e.message}`);
            }
        }
        if (deletedBranches.length > 0) {
            this._notifySupervisor('SCOUT_BRANCHES_CLEANED', specificThreadId || 'cleanup', { branchesDeleted: deletedBranches });
        }
    }
}
