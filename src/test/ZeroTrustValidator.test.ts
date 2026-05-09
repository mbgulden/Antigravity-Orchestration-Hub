import * as assert from 'assert';
import { ZeroTrustValidator } from '../security/ZeroTrustValidator';
import { IBoltOn, AgentTaskState } from '../boltons/types';

suite('ZeroTrustValidator Unit Tests', () => {
    const validator = new ZeroTrustValidator();

    test('validateExecutionStart throws if boltOn is null', () => {
        assert.throws(() => {
            validator.validateExecutionStart(null as any, {} as any);
        }, /BoltOn is required/);
    });

    test('validateExecutionStart throws if state is null', () => {
        const mockBoltOn = { id: 'test-bolt' } as unknown as IBoltOn;
        assert.throws(() => {
            validator.validateExecutionStart(mockBoltOn, null as any);
        }, /Received null or undefined state/);
    });

    test('validateExecutionStart throws if taskId is missing', () => {
        const mockBoltOn = { id: 'test-bolt' } as unknown as IBoltOn;
        const invalidState = { taskId: '' } as AgentTaskState;
        assert.throws(() => {
            validator.validateExecutionStart(mockBoltOn, invalidState);
        }, /missing a valid 'taskId'/);
    });

    test('validateExecutionStart throws if Bolt-On pre-conditions fail', () => {
        const mockBoltOn = {
            id: 'test-bolt',
            validatePreConditions: (state: AgentTaskState) => {
                throw new Error('Custom pre-condition failure');
            }
        } as unknown as IBoltOn;
        const state = { taskId: 'task-123' } as AgentTaskState;
        assert.throws(() => {
            validator.validateExecutionStart(mockBoltOn, state);
        }, /Pre-condition failure.*Custom pre-condition failure/);
    });
});
