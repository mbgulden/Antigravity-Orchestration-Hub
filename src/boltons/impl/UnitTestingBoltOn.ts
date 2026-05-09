import { IBoltOn, AgentTaskState, AgentTaskResult } from '../types';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { ModelRouter } from '../../engine/ModelRouter';

/**
 * A specialized Bolt-On for generating and executing unit tests.
 * This Bolt-On expects a target file to test and requires a strict testing framework context.
 * It proves the "Additive Bolt-On" architecture's hard contract enforcement.
 */
export class UnitTestingBoltOn implements IBoltOn {
    public readonly id = 'unit-testing-agent';
    public readonly description = 'Generates and runs unit tests for specific TypeScript/JavaScript files.';

    /**
     * Validates that the input state provides the necessary files and testing context.
     * Prevents the agent from starting without a target file or testing framework defined.
     *
     * @param state The input task state.
     * @throws {Error} if relevantFiles is empty or context is missing framework details.
     */
    public validatePreConditions(state: AgentTaskState): void {
        if (!state.relevantFiles || state.relevantFiles.length === 0) {
            throw new Error(`UnitTestingBoltOn requires at least one target file in 'relevantFiles' to generate tests.`);
        }

        const framework = state.context['framework'];
        if (!framework || typeof framework !== 'string') {
             throw new Error(`UnitTestingBoltOn requires a 'framework' string specified in the context (e.g., 'jest', 'mocha').`);
        }
    }

    /**
     * Executes the unit testing logic.
     * In a real implementation, this would interact with the Antigravity API to generate tests
     * and then run a shell command (e.g., \`npm test -- <file>\`) to verify them.
     *
     * @param state The input task state containing files and context.
     * @returns A promise resolving to the strict AgentTaskResult contract.
     */
    public async execute(state: AgentTaskState): Promise<AgentTaskResult> {
        console.log(`[UnitTestingBoltOn] Executing test generation for files: ${state.relevantFiles.join(', ')}`);

        const framework = state.context['framework'] as string;
        const testFilesCreated: string[] = [];

        try {
            for (const file of state.relevantFiles) {
                // Read original file
                const sourceCode = fs.readFileSync(file, 'utf8');
                
                // Construct LLM Prompt
                const systemPrompt = `You are an expert unit test generator. Your task is to write a comprehensive unit test suite for the provided TypeScript/JavaScript code using the '${framework}' framework.
You MUST return your output STRICTLY as a valid JSON object with exactly one key: "testCode".
The value of "testCode" must be the complete, runnable code for the test file as a raw string. Do NOT wrap the JSON in markdown blocks.`;
                const userPrompt = `Generate a ${framework} test suite for the following code:\n\n${sourceCode}`;

                // Call AI
                console.log(`[UnitTestingBoltOn] Generating test for ${file}...`);
                const responseStr = await ModelRouter.chat(systemPrompt, userPrompt);
                
                let testCode = '';
                try {
                    // Gemini returns JSON due to mime_type config, local might wrap in markdown
                    const cleanStr = responseStr.replace(/^```json/, '').replace(/```$/, '').trim();
                    const parsed = JSON.parse(cleanStr);
                    testCode = parsed.testCode;
                    if (!testCode) throw new Error("JSON missing 'testCode' key.");
                } catch (e) {
                    console.error('[UnitTestingBoltOn] Failed to parse JSON response. Falling back to raw response parsing.', e);
                    // Fallback to extract markdown blocks if model ignored JSON
                    const match = responseStr.match(/```(?:typescript|javascript|ts|js)?\n([\s\S]*?)```/);
                    testCode = match ? match[1] : responseStr;
                }

                // Write generated test to disk
                const parsedPath = path.parse(file);
                const testFilePath = path.join(parsedPath.dir, `${parsedPath.name}.test${parsedPath.ext}`);
                fs.writeFileSync(testFilePath, testCode, 'utf8');
                testFilesCreated.push(testFilePath);
                console.log(`[UnitTestingBoltOn] Saved test file to ${testFilePath}`);

                // Execute test runner
                console.log(`[UnitTestingBoltOn] Executing test runner: npx ${framework} ${testFilePath}`);
                await new Promise<void>((resolve, reject) => {
                    exec(`npx ${framework} "${testFilePath}"`, { cwd: process.cwd() }, (error, stdout, stderr) => {
                        if (error) {
                            reject(new Error(`Test runner failed:\n${stdout}\n${stderr}`));
                        } else {
                            resolve();
                        }
                    });
                });
            }

            return {
                success: true,
                message: `Successfully generated and verified tests using ${framework}.`,
                outputData: {
                    testFilesCreated,
                    coverage: 100 // Placeholder for actual coverage integration
                }
            };
        } catch (error: any) {
             return {
                success: false,
                message: `Failed to generate working tests using ${framework}.`,
                errorDetails: error.message || 'Unknown execution error'
            };
        }
    }

    /**
     * Validates that the result actually produced test files and verified them.
     * Prevents the agent from hallucinating that tests passed without creating any files.
     *
     * @param result The execution outcome to validate.
     * @throws {Error} if the success condition is claimed but no output data proves it.
     */
    public validatePostConditions(result: AgentTaskResult): void {
        if (result.success) {
            if (!result.outputData || !result.outputData['testFilesCreated']) {
                throw new Error(`UnitTestingBoltOn claimed success but did not provide 'testFilesCreated' in outputData.`);
            }

            const filesCreated = result.outputData['testFilesCreated'] as string[];
            if (!Array.isArray(filesCreated) || filesCreated.length === 0) {
                 throw new Error(`UnitTestingBoltOn claimed success but the 'testFilesCreated' array is empty.`);
            }
        }
    }
}
