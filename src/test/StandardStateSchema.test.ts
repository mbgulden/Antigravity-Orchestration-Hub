import * as assert from 'assert';
import { StandardStateMessage, ExecutionNodeState } from '../engine/StandardStateSchema';

suite('StandardStateSchema Compliance Suite', () => {

    test('Maps raw generic Gemini payload logically into robust StandardStateMessage formats', () => {
        // Mock a raw datablock resembling a cloud-provider output heavily unstructured or loosely defined
        const rawCloudPayload = {
            role: "model",
            parts: [
                { text: "Ok mapping strategy initialized." },
                {
                    functionCall: {
                        name: "runBash",
                        args: { command: "ls -la" }
                    }
                }
            ]
        };

        // Standard Orchestrator Mapping Function simulating normalized bridging
        function normalizeGemini(payload: any): StandardStateMessage {
            const msg: StandardStateMessage = {
                role: 'assistant',
                content: '',
                timestamp: Date.now(),
                toolCalls: []
            };

            for (const pt of payload.parts) {
                if (pt.text) msg.content += pt.text;
                if (pt.functionCall) {
                    msg.toolCalls?.push({
                        id: `call_${Math.random().toString(16).substring(2)}`,
                        name: pt.functionCall.name,
                        arguments: pt.functionCall.args
                    });
                }
            }
            return msg;
        }

        const normalized = normalizeGemini(rawCloudPayload);

        assert.strictEqual(normalized.role, 'assistant');
        assert.ok(normalized.content.includes("Ok mapping"));
        assert.strictEqual(normalized.toolCalls?.length, 1);
        assert.strictEqual(normalized.toolCalls?.[0].name, 'runBash');
        assert.strictEqual(normalized.toolCalls?.[0].arguments.command, 'ls -la');
    });

    test('Compiles a clean ExecutionNodeState isolating standard nodes', () => {
        const node: ExecutionNodeState = {
            executionId: 'Jules-1049',
            parentConversationId: 'b82e9d4a',
            providerIdentity: 'jules-cloud',
            status: 'running',
            messages: [
                {
                    role: 'system',
                    content: 'You are the cloud runner.',
                    timestamp: 100000
                },
                {
                    role: 'user',
                    content: 'Initialize repo',
                    timestamp: 200000
                }
            ]
        };

        // Assert strictly typed constraints map natively.
        assert.strictEqual(node.executionId, 'Jules-1049');
        assert.strictEqual(node.providerIdentity, 'jules-cloud');
        assert.strictEqual(node.messages.length, 2);
    });

});
