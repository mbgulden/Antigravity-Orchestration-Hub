import * as assert from 'assert';
import * as fs from 'fs';
import * as child_process from 'child_process';
import { UnitTestingBoltOn } from './UnitTestingBoltOn';
import { AgentTaskState, AgentTaskResult } from '../types';
import { ModelRouter } from '../../engine/ModelRouter';

describe('UnitTestingBoltOn Test Suite', () => {
    let boltOn: UnitTestingBoltOn;
    
    let originalReadFileSync: any;
    let originalWriteFileSync: any;
    let originalExec: any;
    let originalChat: any;

    beforeEach(() => {
        boltOn = new UnitTestingBoltOn();
        originalReadFileSync = fs.readFileSync;
        originalWriteFileSync = fs.writeFileSync;
        originalExec = child_process.exec;
        originalChat = ModelRouter.chat;
    });

    afterEach(() => {
        (fs as any).readFileSync = originalReadFileSync;
        (fs as any).writeFileSync = originalWriteFileSync;
        (child_process as any).exec = originalExec;
        ModelRouter.chat = originalChat;
    });

    describe('validatePreConditions', () => {
        it('should throw if no relevantFiles are provided', () => {
            const state: AgentTaskState = { taskId: '1', intent: 'test', relevantFiles: [], context: { framework: 'jest' } };
            assert.throws(
                () => boltOn.validatePreConditions(state),
                /UnitTestingBoltOn requires at least one target file in 'relevantFiles'/
            );
        });

        it('should throw if framework is missing from context', () => {
            const state: AgentTaskState = { taskId: '1', intent: 'test', relevantFiles: ['src/index.ts'], context: {} };
            assert.throws(
                () => boltOn.validatePreConditions(state),
                /UnitTestingBoltOn requires a 'framework' string specified in the context/
            );
        });

        it('should pass with valid state', () => {
            const state: AgentTaskState = { taskId: '1', intent: 'test', relevantFiles: ['src/index.ts'], context: { framework: 'jest' } };
            assert.doesNotThrow(() => boltOn.validatePreConditions(state));
        });
    });

    describe('execute', () => {
        it('should generate tests and execute runner successfully', async () => {
            const state: AgentTaskState = { taskId: '1', intent: 'test', relevantFiles: ['src/index.ts'], context: { framework: 'jest' } };
            
            // Mock file system
            (fs as any).readFileSync = () => 'export const add = (a, b) => a + b;';
            (fs as any).writeFileSync = () => {};

            // Mock LLM
            ModelRouter.chat = async () => JSON.stringify({
                testCode: 'test("add", () => { expect(add(1, 2)).toBe(3); });'
            });

            // Mock test execution (exec)
            (child_process as any).exec = (cmd: any, opts: any, callback: any) => {
                callback(null, 'Tests passed', '');
                return {} as any;
            };

            const result = await boltOn.execute(state);

            assert.strictEqual(result.success, true);
            assert.strictEqual(result.message, 'Successfully generated and verified tests using jest.');
            assert.ok(result.outputData);
            assert.deepStrictEqual(result.outputData.testFilesCreated, ['src\\index.test.ts']);
        });

        it('should handle LLM parsing failures and shell execution failures', async () => {
            const state: AgentTaskState = { taskId: '1', intent: 'test', relevantFiles: ['src/index.ts'], context: { framework: 'jest' } };
            
            (fs as any).readFileSync = () => 'bad code';
            (fs as any).writeFileSync = () => {};

            // Mock LLM returning bad data but we assume it writes something
            ModelRouter.chat = async () => 'bad json';

            // Mock test execution failure
            (child_process as any).exec = (cmd: any, opts: any, callback: any) => {
                callback(new Error('Test failed'), '', 'Syntax error');
                return {} as any;
            };

            const result = await boltOn.execute(state);

            assert.strictEqual(result.success, false);
            assert.strictEqual(result.message, 'Failed to generate working tests using jest.');
            assert.match(result.errorDetails || '', /Test runner failed/);
        });
    });

    describe('validatePostConditions', () => {
        it('should pass a successful result that created test files', () => {
            const result: AgentTaskResult = {
                success: true,
                message: 'Done',
                outputData: { testFilesCreated: ['src/index.test.ts'] }
            };
            assert.doesNotThrow(() => boltOn.validatePostConditions(result));
        });

        it('should throw if success claimed without outputData', () => {
            const result: AgentTaskResult = { success: true, message: 'Done' };
            assert.throws(
                () => boltOn.validatePostConditions(result),
                /UnitTestingBoltOn claimed success but did not provide 'testFilesCreated' in outputData/
            );
        });

        it('should throw if success claimed with an empty testFilesCreated array', () => {
            const result: AgentTaskResult = { success: true, message: 'Done', outputData: { testFilesCreated: [] } };
            assert.throws(
                () => boltOn.validatePostConditions(result),
                /UnitTestingBoltOn claimed success but the 'testFilesCreated' array is empty/
            );
        });

        it('should pass a failure result without output validation', () => {
            const result: AgentTaskResult = {
                success: false,
                message: 'Failed to generate',
                errorDetails: 'Syntax error'
            };
            assert.doesNotThrow(() => boltOn.validatePostConditions(result));
        });
    });
});
