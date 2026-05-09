import * as assert from 'assert';
import * as vscode from 'vscode';
import { SwarmOrchestrator } from '../engine/SwarmOrchestrator';
import { AgentContract } from '../engine/ContractManager';

suite('SwarmOrchestrator Test Suite', () => {

    let orchestrator: SwarmOrchestrator;
    let originalVscodeWindowStubs: any;
    let errorMessages: string[] = [];
    let resolveSessionSpy: any = null;

    setup(() => {
        errorMessages = [];
        resolveSessionSpy = null;

        // Save originals
        originalVscodeWindowStubs = {
            showInformationMessage: vscode.window.showInformationMessage,
            showWarningMessage: vscode.window.showWarningMessage,
            showErrorMessage: vscode.window.showErrorMessage
        };

        // Prevent UI spam during tests and capture errors
        vscode.window.showInformationMessage = async () => undefined;
        vscode.window.showWarningMessage = async () => undefined;
        vscode.window.showErrorMessage = async (msg: string) => {
            errorMessages.push(msg);
            return undefined;
        };

        const mockHandoffProtocol = {} as any;
        const mockContractManager = {
            createContract: () => {}
        } as any;
        const mockLockManager = {} as any;
        const mockBoltOnRegistry = {} as any;
        const mockBudgetManager = {
            initializeThread: () => {}
        } as any;
        const mockSessionTracker = {
            createSession: async () => ({}),
            getSessionByContract: (threadId: string) => ({ sessionId: 'sess-' + threadId }),
            resolveSession: async (sessionId: string, status: string) => {
                resolveSessionSpy = { sessionId, status };
            }
        } as any;

        orchestrator = new SwarmOrchestrator(
            mockHandoffProtocol,
            mockContractManager,
            mockLockManager,
            mockBoltOnRegistry,
            mockBudgetManager,
            mockSessionTracker
        );

        // Stub out provision CLI to prevent file operations
        (orchestrator as any)._provisionSwarmCLI = () => {};
    });

    teardown(() => {
        // Restore originals
        vscode.window.showInformationMessage = originalVscodeWindowStubs.showInformationMessage;
        vscode.window.showWarningMessage = originalVscodeWindowStubs.showWarningMessage;
        vscode.window.showErrorMessage = originalVscodeWindowStubs.showErrorMessage;
    });

    test('dispatchHeadlessMegaprompt catches and reports decomposition errors', async () => {
        // Force the planner to throw
        (orchestrator as any)._planner.decomposeMegaprompt = async () => {
            throw new Error('API Rate Limit Exceeded');
        };

        await orchestrator.dispatchHeadlessMegaprompt('Do a task');

        assert.ok(errorMessages.length > 0, 'Should have logged an error message');
        assert.ok(errorMessages[0].includes('API Rate Limit Exceeded'), 'Error message should contain original error text');
    });

    test('spawnDelegatesFromContracts catches Headless API execution errors and resolves session as failed', async () => {
        const contract: AgentContract = {
            threadId: 'th-fail-01',
            personaId: 'CORE-LOGIC-PLANNER',
            role: 'Planner',
            taskDescription: 'Plan it',
            allowedDirectories: [],
            readOnlyDirectories: [],
            targetHead: 'Headless API'
        };

        // Force executor to reject
        (orchestrator as any)._headlessExecutor.execute = async () => {
            throw new Error('Headless Crash');
        };

        await orchestrator.spawnDelegatesFromContracts([contract]);

        // We need to wait for the unhandled promise rejection in the loop
        await new Promise(resolve => setTimeout(resolve, 50));

        assert.ok(errorMessages.length > 0, 'Should have shown UI error for Headless crash');
        assert.ok(errorMessages.some(m => m.includes('Headless Crash')), 'Should contain error text');
        assert.ok(resolveSessionSpy !== null, 'resolveSession should be called');
        assert.strictEqual(resolveSessionSpy.sessionId, 'sess-th-fail-01');
        assert.strictEqual(resolveSessionSpy.status, 'failed');
    });

    test('spawnDelegatesFromContracts catches Local AI execution errors and resolves session as failed', async () => {
        const contract: AgentContract = {
            threadId: 'th-fail-02',
            personaId: 'CORE-LOGIC-PLANNER',
            role: 'Planner',
            taskDescription: 'Plan it locally',
            allowedDirectories: [],
            readOnlyDirectories: [],
            targetHead: 'Local AI'
        };

        // Force executor to reject
        (orchestrator as any)._localExecutor.execute = async () => {
            throw new Error('OOM Error');
        };

        await orchestrator.spawnDelegatesFromContracts([contract]);

        // Wait for unhandled promise rejection to propagate
        await new Promise(resolve => setTimeout(resolve, 50));

        assert.ok(errorMessages.length > 0, 'Should have shown UI error for Local AI crash');
        assert.ok(errorMessages.some(m => m.includes('OOM Error')), 'Should contain error text');
        assert.ok(resolveSessionSpy !== null, 'resolveSession should be called');
        assert.strictEqual(resolveSessionSpy.sessionId, 'sess-th-fail-02');
        assert.strictEqual(resolveSessionSpy.status, 'failed');
    });

    test('spawnDelegatesFromContracts catches GitHub Jules execution errors and resolves session as failed', async () => {
        const contract: AgentContract = {
            threadId: 'th-fail-03',
            personaId: 'CORE-LOGIC-PLANNER',
            role: 'Planner',
            taskDescription: 'Review it',
            allowedDirectories: [],
            readOnlyDirectories: [],
            targetHead: 'GitHub Jules'
        };

        // Force executor to reject
        (orchestrator as any)._julesExecutor.execute = async () => {
            throw new Error('API Down');
        };

        await orchestrator.spawnDelegatesFromContracts([contract]);

        // Wait for unhandled promise rejection to propagate
        await new Promise(resolve => setTimeout(resolve, 50));

        // Note: SwarmOrchestrator does not show a window error for Jules, it just console.logs
        // But it DOES call _resolveSessionAsFailed
        assert.ok(resolveSessionSpy !== null, 'resolveSession should be called');
        assert.strictEqual(resolveSessionSpy.sessionId, 'sess-th-fail-03');
        assert.strictEqual(resolveSessionSpy.status, 'failed');
    });
});
