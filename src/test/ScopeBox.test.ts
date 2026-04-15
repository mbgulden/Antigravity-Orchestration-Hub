import * as assert from 'assert';
import { SwarmPlanner } from '../engine/SwarmPlanner';
import { ModelRouter } from '../engine/ModelRouter';
import { AgentContract } from '../engine/ContractManager';
import * as vscode from 'vscode';

suite('ScopeBox Constraint Testing Suite', () => {

    let planner: SwarmPlanner;
    let originalModelRouterChat: any;
    let originalVscodeWindowStubs: any;

    setup(() => {
        planner = new SwarmPlanner();

        // Save originals
        originalModelRouterChat = ModelRouter.chat;
        originalVscodeWindowStubs = {
            showInformationMessage: vscode.window.showInformationMessage,
            showWarningMessage: vscode.window.showWarningMessage,
            showErrorMessage: vscode.window.showErrorMessage
        };

        // Prevent UI spam during tests
        vscode.window.showInformationMessage = async () => undefined;
        vscode.window.showWarningMessage = async () => undefined;
        vscode.window.showErrorMessage = async () => undefined;
    });

    teardown(() => {
        // Restore originals
        ModelRouter.chat = originalModelRouterChat;
        vscode.window.showInformationMessage = originalVscodeWindowStubs.showInformationMessage;
        vscode.window.showWarningMessage = originalVscodeWindowStubs.showWarningMessage;
        vscode.window.showErrorMessage = originalVscodeWindowStubs.showErrorMessage;
    });

    test('SwarmPlanner successfully extracts JSON ScopeBox from LLM decomposition', async () => {
        // Mock a perfect LLM payload conforming to Phase B3 Strict Scoping
        const mockLLMJSON = `
        [
            {
                "personaId": "CORE-LOGIC-PLANNER",
                "description": "Refactor the logic.",
                "allowedDirectories": ["src/logic"],
                "readOnlyDirectories": [],
                "targetHead": "Headless API",
                "scopeBox": {
                    "allowed_files": ["src/logic/CoreEngine.ts"],
                    "forbidden_directories": ["src/ui/", "src/components/"],
                    "max_actions": 3,
                    "objective_exit_criteria": "The CoreEngine builds cleanly."
                }
            }
        ]`;

        ModelRouter.chat = async () => mockLLMJSON;

        const contracts: AgentContract[] = await planner.decomposeMegaprompt('Do logic refactoring');

        assert.strictEqual(contracts.length, 1);
        const contract = contracts[0];
        
        assert.ok(contract.scopeBox !== undefined, 'ScopeBox should exist natively on returned AgentContract');
        assert.strictEqual(contract.scopeBox!.allowed_files[0], 'src/logic/CoreEngine.ts');
        assert.strictEqual(contract.scopeBox!.forbidden_directories[0], 'src/ui/');
        assert.strictEqual(contract.scopeBox!.max_actions, 3);
        assert.strictEqual(contract.scopeBox!.objective_exit_criteria, 'The CoreEngine builds cleanly.');
    });

    test('SwarmPlanner falls back gracefully to default ScopeBox if missing from LLM', async () => {
        // Mock legacy or hallucinating LLM payload
        const mockLLMJSON = `
        [
            {
                "personaId": "CORE-LOGIC-PLANNER",
                "description": "Just do it.",
                "allowedDirectories": ["src/"],
                "readOnlyDirectories": [],
                "targetHead": "Headless API"
            }
        ]`; // Note: NO scopeBox field

        ModelRouter.chat = async () => mockLLMJSON;

        const contracts: AgentContract[] = await planner.decomposeMegaprompt('Do something');

        assert.strictEqual(contracts.length, 1);
        const contract = contracts[0];
        
        // As defined in the Phase B3 rules, it falls back to a restrictive default
        assert.ok(contract.scopeBox !== undefined);
        assert.strictEqual(contract.scopeBox!.allowed_files.length, 0); 
        assert.strictEqual(contract.scopeBox!.max_actions, 5);
        assert.strictEqual(contract.scopeBox!.objective_exit_criteria, 'Task completed successfully.');
    });
});
