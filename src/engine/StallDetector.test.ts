import * as assert from "assert";
import { StallDetector } from "./StallDetector";
import type { SessionState, SessionAction } from "./SessionTypes";

describe("StallDetector Test Suite", () => {

    function createMockAction(result: "success" | "error", errorDetail?: string): SessionAction {
        return {
            tick: 1,
            timestamp: Date.now(),
            action: "test_action",
            target: "test_target",
            result,
            errorDetail
        };
    }

    it("should not flag a stall when metrics are below thresholds", () => {
        let state: SessionState = {
            sessionId: "123",
            contractThreadId: "456",
            agentRole: "code_writer" as any,
            status: "active",
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null,
            actionLog: [createMockAction("success")],
            reducerState: {
                lastAction: "test_action",
                lastTarget: "test_target",
                errorType: null,
                errorMessage: null,
                attemptCount: 1,
                stallTicks: 1,
                tokensBurned: 100
            }
        };

        let result = StallDetector.evaluate(state);
        assert.strictEqual(result.isStalled, false);
    });

    it("should flag 'Similar Command Loop' when attemptCount >= 3", () => {
        let state: SessionState = {
            sessionId: "123",
            contractThreadId: "456",
            agentRole: "code_writer" as any,
            status: "active",
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null,
            actionLog: [
                createMockAction("error"),
                createMockAction("error"),
                createMockAction("error")
            ],
            reducerState: {
                lastAction: "test_action",
                lastTarget: "test_target",
                errorType: null,
                errorMessage: null,
                attemptCount: 3,
                stallTicks: 1,
                tokensBurned: 100
            }
        };

        let result = StallDetector.evaluate(state);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes("Similar Command Loop"));
    });

    it("should flag 'Output Stagnation' when stallTicks >= 3", () => {
        let state: SessionState = {
            sessionId: "123",
            contractThreadId: "456",
            agentRole: "code_writer" as any,
            status: "active",
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null,
            actionLog: [],
            reducerState: {
                lastAction: "test_action",
                lastTarget: "test_target",
                errorType: null,
                errorMessage: null,
                attemptCount: 1,
                stallTicks: 3,
                tokensBurned: 100
            }
        };

        let result = StallDetector.evaluate(state);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes("Output Stagnation"));
    });

    it("should flag 'Error Persistence' when the same error occurs 3 times", () => {
        let state: SessionState = {
            sessionId: "123",
            contractThreadId: "456",
            agentRole: "code_writer" as any,
            status: "active",
            createdAt: 0,
            updatedAt: 0,
            resolvedAt: null,
            actionLog: [
                createMockAction("error", "ENOENT: no such file"),
                createMockAction("success"), // Should reset count
                createMockAction("error", "ENOENT: no such file"),
                createMockAction("error", "ENOENT: no such file"),
                createMockAction("error", "ENOENT: no such file")
            ],
            reducerState: {
                lastAction: "test_action",
                lastTarget: "test_target",
                errorType: null,
                errorMessage: null,
                attemptCount: 1,
                stallTicks: 1,
                tokensBurned: 100
            }
        };

        let result = StallDetector.evaluate(state);
        assert.strictEqual(result.isStalled, true);
        assert.ok(result.reason?.includes("Error Persistence"));
        assert.strictEqual(result.stalledTurns.length, 4);
    });

});
