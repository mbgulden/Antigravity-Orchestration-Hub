/**
 * EvalTypes — Shared interfaces for the Golden Eval infrastructure.
 *
 * Extracted into a standalone file so AgentEvalRunner, golden.eval.ts,
 * and EvalReporter can all reference the same types without circular
 * imports or exceeding the 400-line file limit.
 *
 * IMPORTANT: This file must NEVER import 'vscode'. It runs via ts-node
 * outside the extension host during `npm run eval:golden`.
 */

/** Configuration for a single Golden Eval test case. */
export interface EvalConfig {
    /** Human-readable name for this eval (e.g., "Deterministic Hot Path") */
    name: string;
    /** Files to seed into the sandbox before the agent runs */
    seedFiles: { relativePath: string; content: string }[];
    /** The prompt/intention given to the Orchestrator */
    prompt: string;
    /** Environment constraints (e.g., uninstalled libraries, locked permissions) */
    environmentConstraints?: EnvironmentConstraint[];
    /** Maximum wall-clock time before the eval is considered failed (ms) */
    timeoutMs: number;
    /** The assertion function — receives the sandbox path, returns pass/fail */
    assert: (sandboxPath: string) => Promise<EvalAssertionResult>;
}

/** A constraint applied to the sandbox environment before the agent runs. */
export interface EnvironmentConstraint {
    type: 'uninstall_package' | 'lock_permissions' | 'delete_file' | 'inject_error';
    target: string;
    details?: string;
}

/** The result of running the eval's assertion function. */
export interface EvalAssertionResult {
    passed: boolean;
    reason: string;
    /** Artifacts produced by the agent (for forensic review) */
    artifacts: string[];
}

/** The full report for a single eval execution. */
export interface EvalReport {
    evalName: string;
    passed: boolean;
    durationMs: number;
    sessionsSpawned: number;
    wipesTriggered: number;
    antiPatternsInjected: string[];
    assertionResult: EvalAssertionResult;
    telemetryLogPath: string;
}
