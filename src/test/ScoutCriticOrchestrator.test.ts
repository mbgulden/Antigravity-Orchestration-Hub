import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { ScoutCriticOrchestrator } from '../engine/ScoutCriticOrchestrator';
import { AgentContract } from '../engine/ContractManager';
import { CriticReview, ScoutReport } from '../engine/ScoutReport';

suite('ScoutCriticOrchestrator Test Suite', () => {

    let orchestrator: ScoutCriticOrchestrator;
    let tempDir: string;
    let shellCommandsList: string[] = [];
    let executeOptionsSpy: any = null;

    setup(async () => {
        shellCommandsList = [];
        executeOptionsSpy = null;
        
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-test-'));

        // Mock dependencies with required methods
        const mockContractManager = {
            createContract: () => {}
        } as any;

        const mockSessionTracker = {
            createSession: async () => ({})
        } as any;

        const mockJulesExecutor = {
            execute: async (contract: any, options: any) => {
                executeOptionsSpy = { contract, options };
            }
        } as any;

        const mockUiProcessor = {
            processQueue: async (queue: any[]) => {
                executeOptionsSpy = { queuedContracts: queue };
            }
        } as any;

        orchestrator = new ScoutCriticOrchestrator(
            mockContractManager, 
            mockSessionTracker, 
            mockJulesExecutor, 
            mockUiProcessor
        );

        // Inject workspace root
        (orchestrator as any)._workspaceRoot = tempDir;

        // Stub the shell command internally
        (orchestrator as any)._executeShellCommand = async (cwd: string, cmd: string, args: string[]) => {
            shellCommandsList.push(cmd + ' ' + args.join(' '));
            return '';
        };

        // Stub notify supervisor
        (orchestrator as any)._notifySupervisor = () => {};
    });

    teardown(() => {
        try {
            fs.rmSync(tempDir, { recursive: true, force: true });
        } catch (e) {}
    });

    test('dispatchScoutMission executes Jules correctly on scout branch', async () => {
        const contract: AgentContract = {
            threadId: 'th-scout-01',
            personaId: 'SCOUT-EXPLORER',
            role: 'Scout',
            taskDescription: 'Explore stuff',
            allowedDirectories: [],
            readOnlyDirectories: [],
            targetHead: 'GitHub Jules'
        };

        orchestrator.dispatchScoutMission(contract).catch(() => {});

        // Since it's synchronous dispatch (the JULES execution call):
        assert.ok(executeOptionsSpy !== null, 'Jules execute should be called');
        assert.strictEqual(executeOptionsSpy.options.scoutBranch, 'scout/th-scout-01');
        assert.strictEqual(executeOptionsSpy.options.isScoutMission, true);
        assert.ok(executeOptionsSpy.contract.taskDescription.includes('SCOUT MISSION INSTRUCTIONS'));
    });

    test('processScoutReport validates and routes to UiQueueProcessor', async () => {
        const threadId = 'th-scout-02';
        const reportPath = path.join(tempDir, '.antigravity', 'scout-reports', `${threadId}.json`);
        
        const validReport: ScoutReport = {
            contractThreadId: threadId,
            explorationObjective: 'Test run',
            completedAt: new Date().toISOString(),
            paths: [],
            verdict: 'NO_CLEAR_WINNER',
            verdictReasoning: 'Inconclusive',
            recommendedBranch: null
        };

        fs.mkdirSync(path.dirname(reportPath), { recursive: true });
        fs.writeFileSync(reportPath, JSON.stringify(validReport));

        await orchestrator.processScoutReport(reportPath, threadId);

        assert.ok(executeOptionsSpy !== null, 'UiQueueProcessor should be called');
        assert.strictEqual(executeOptionsSpy.queuedContracts[0].personaId, 'CRITIC-VALIDATOR');
    });

    test('processCriticReview correctly handles VALIDATED verdict', async () => {
        const review: CriticReview = {
            scoutReportId: 'th-scout-03',
            verdict: 'VALIDATED',
            pathValidations: [],
            authorizedPath: 'scout/th-scout-03-pathA',
            constraints: [],
            reviewedAt: new Date().toISOString()
        };

        fs.mkdirSync(path.join(tempDir, '.antigravity', 'scout-lineage'), { recursive: true });
        await orchestrator.processCriticReview(review, 'th-scout-03');

        assert.ok(shellCommandsList.includes('git fetch origin'), 'Should fetch origin');
        assert.ok(shellCommandsList.includes('git checkout -b feature/th-scout-03-impl origin/scout/th-scout-03-pathA'), 'Should checkout feature branch');
    });

    test('processCriticReview correctly handles REJECTED verdict', async () => {
        const review: CriticReview = {
            scoutReportId: 'th-scout-04',
            verdict: 'REJECTED',
            pathValidations: [],
            authorizedPath: null,
            constraints: [],
            reviewedAt: new Date().toISOString()
        };

        fs.mkdirSync(path.join(tempDir, '.antigravity', 'scout-lineage'), { recursive: true });
        await orchestrator.processCriticReview(review, 'th-scout-04');

        const hasCheckout = shellCommandsList.some(c => c.includes('git checkout'));
        assert.strictEqual(hasCheckout, false, 'Should NOT checkout branch');
        assert.ok(shellCommandsList.includes('git push origin --delete scout/th-scout-04'), 'Should delete remote branch');
    });

    test('cleanupScoutBranches performs expected branch deletions', async () => {
        await orchestrator.cleanupScoutBranches(72, 'thread-expired-01');
        assert.ok(shellCommandsList.includes('git push origin --delete scout/thread-expired-01'));
        assert.ok(shellCommandsList.includes('git branch -D scout/thread-expired-01'));
    });
});
