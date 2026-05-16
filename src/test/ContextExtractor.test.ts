import * as assert from 'assert';
import { ContextExtractor } from '../engine/ContextExtractor';
import { ModelRouter } from '../engine/ModelRouter';

suite('ContextExtractor Evaluation Suite', () => {

    let originalChat: typeof ModelRouter.chat;

    setup(() => {
        originalChat = ModelRouter.chat;
    });

    teardown(() => {
        ModelRouter.chat = originalChat;
    });

    test('ContextExtractor strips markdown and extracts valid JSON', async () => {
        ModelRouter.chat = async () => `\`\`\`json
{
    "whatWasLearned": ["API requires --auth-token"],
    "filesModified": ["src/index.ts"],
    "antiPatternRule": "Do NOT call the API without an auth token.",
    "nextStepRecommendation": "Fetch the auth token first."
}
\`\`\``;

        const result = await ContextExtractor.performAutopsy([]);

        assert.strictEqual(result.antiPatternRule, "Do NOT call the API without an auth token.");
        assert.deepStrictEqual(result.whatWasLearned, ["API requires --auth-token"]);
    });

    test('ContextExtractor throws Error on missing required string fields', async () => {
        ModelRouter.chat = async () => JSON.stringify({
            whatWasLearned: [],
            filesModified: []
            // missing antiPatternRule and nextStepRecommendation
        });

        await assert.rejects(
            async () => ContextExtractor.performAutopsy([]),
            /Missing required top-level string outputs in extraction JSON/
        );
    });

    test('ContextExtractor throws Error on missing array fields', async () => {
        ModelRouter.chat = async () => JSON.stringify({
            antiPatternRule: "rule",
            nextStepRecommendation: "next"
            // missing whatWasLearned and filesModified
        });

        await assert.rejects(
            async () => ContextExtractor.performAutopsy([]),
            /Missing required array outputs in extraction JSON/
        );
    });
});
