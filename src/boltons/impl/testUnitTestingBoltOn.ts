import { UnitTestingBoltOn } from './UnitTestingBoltOn';
import { AgentTaskState } from '../types';
import * as path from 'path';

async function runTest() {
    const boltOn = new UnitTestingBoltOn();
    
    const state: AgentTaskState = {
        taskId: 'test-123',
        intent: 'Write unit tests',
        relevantFiles: [path.join(__dirname, 'DummyMath.ts')],
        context: {
            framework: 'mocha'
        }
    };

    console.log('Validating preconditions...');
    boltOn.validatePreConditions(state);
    
    console.log('Executing BoltOn...');
    const result = await boltOn.execute(state);
    
    console.log('\nExecution Result:');
    console.log(JSON.stringify(result, null, 2));
    
    console.log('\nValidating postconditions...');
    boltOn.validatePostConditions(result);
    console.log('Validation successful!');
}

runTest().catch(console.error);
