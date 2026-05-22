import * as assert from 'assert';
import { ContextExtractor } from '../engine/ContextExtractor';
import { ModelRouter } from '../engine/ModelRouter';

suite('ContextExtractor Evaluation Suite', () => {
    let originalChat: any;

    setup(() => {
        // Mock ModelRouter.chat
        originalChat = ModelRouter.chat;
    });

    teardown(() => {
        // Restore mock
        ModelRouter.chat = originalChat;
    });

    test('ContextExtractor successfully extracts JSON structure', async () => {
        const mockResponse = JSON.stringify({
            whatWasLearned: ["The database is locked"],
            filesModified: ["src/db/connection.ts"],
            antiPatternRule: "Do not attempt to write while read-lock is active.",
            nextStepRecommendation: "Release the read-lock and retry the write operation."
        });

        ModelRouter.chat = async () => mockResponse;

        const result = await ContextExtractor.performAutopsy([]);

        assert.deepStrictEqual(result.whatWasLearned, ["The database is locked"]);
        assert.deepStrictEqual(result.filesModified, ["src/db/connection.ts"]);
        assert.strictEqual(result.antiPatternRule, "Do not attempt to write while read-lock is active.");
        assert.strictEqual(result.nextStepRecommendation, "Release the read-lock and retry the write operation.");
    });

    test('ContextExtractor successfully strips markdown tags from response', async () => {
        const mockResponse = `\`\`\`json\n` + JSON.stringify({
            whatWasLearned: ["Testing markdown stripping"],
            filesModified: ["test.ts"],
            antiPatternRule: "Do not return markdown.",
            nextStepRecommendation: "Return plain JSON."
        }) + `\n\`\`\``;

        ModelRouter.chat = async () => mockResponse;

        const result = await ContextExtractor.performAutopsy([]);

        assert.deepStrictEqual(result.whatWasLearned, ["Testing markdown stripping"]);
        assert.deepStrictEqual(result.filesModified, ["test.ts"]);
        assert.strictEqual(result.antiPatternRule, "Do not return markdown.");
        assert.strictEqual(result.nextStepRecommendation, "Return plain JSON.");
    });

    test('ContextExtractor throws error for missing required string outputs', async () => {
        const mockResponse = JSON.stringify({
            whatWasLearned: ["Missing string outputs"],
            filesModified: ["test.ts"]
            // Missing antiPatternRule and nextStepRecommendation
        });

        ModelRouter.chat = async () => mockResponse;

        try {
            await ContextExtractor.performAutopsy([]);
            assert.fail('Should have thrown an error');
        } catch (error: any) {
            assert.strictEqual(error.message, 'Autopsy Generation Failed: Missing required top-level string outputs in extraction JSON.');
        }
    });

    test('ContextExtractor throws error for missing required array outputs', async () => {
        const mockResponse = JSON.stringify({
            antiPatternRule: "Do not forget arrays.",
            nextStepRecommendation: "Include arrays in response."
            // Missing whatWasLearned and filesModified
        });

        ModelRouter.chat = async () => mockResponse;

        try {
            await ContextExtractor.performAutopsy([]);
            assert.fail('Should have thrown an error');
        } catch (error: any) {
            assert.strictEqual(error.message, 'Autopsy Generation Failed: Missing required array outputs in extraction JSON.');
        }
    });

    test('ContextExtractor throws error for invalid JSON', async () => {
        const mockResponse = `{ invalid json `;

        ModelRouter.chat = async () => mockResponse;

        try {
            await ContextExtractor.performAutopsy([]);
            assert.fail('Should have thrown an error');
        } catch (error: any) {
            assert.ok(error.message.includes('Autopsy Generation Failed: Expected property name or \'}\' in JSON at position 2') || error.message.includes('Autopsy Generation Failed: Expected property name'));
        }
    });
});
