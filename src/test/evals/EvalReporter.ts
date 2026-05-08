import * as fs from 'fs';
import * as path from 'path';
import { EvalReport } from './EvalTypes';
import { loadEvalConfig } from './EvalModelRouter';

/**
 * EvalReporter — Structured output for Golden Evals.
 *
 * After all evals complete, this class:
 * 1. Writes machine-readable `eval_results.json` to the evals directory.
 * 2. Prints a human-readable box-drawing summary table to stdout.
 * 3. Returns the process exit code (0 = all pass, 1 = any fail).
 *
 * IMPORTANT: No vscode imports. Runs via ts-node.
 */
export class EvalReporter {

    /**
     * Formats and prints the eval results. Returns the process exit code.
     */
    public static report(results: EvalReport[]): number {
        const allPassed = results.every(r => r.passed);
        const passCount = results.filter(r => r.passed).length;

        // 1. Write machine-readable JSON
        try {
            const config = loadEvalConfig();
            const outputDir = path.resolve(process.cwd(), config.sandboxRoot);
            fs.mkdirSync(outputDir, { recursive: true });
            const jsonPath = path.join(outputDir, 'eval_results.json');
            fs.writeFileSync(jsonPath, JSON.stringify({
                timestamp: new Date().toISOString(),
                totalEvals: results.length,
                passed: passCount,
                failed: results.length - passCount,
                results: results
            }, null, 2), 'utf8');
        } catch (e: any) {
            console.error(`[EvalReporter] Failed to write eval_results.json: ${e.message}`);
        }

        // 2. Print human-readable summary table
        const width = 64;
        const border = '═'.repeat(width);

        console.log(`\n╔${border}╗`);
        console.log(`║${'ANTIGRAVITY GOLDEN EVALS'.padStart(Math.floor((width + 24) / 2)).padEnd(width)}║`);
        console.log(`╠${border}╣`);

        for (const r of results) {
            const icon = r.passed ? '✅' : '❌';
            const status = r.passed ? 'PASS' : 'FAIL';
            const duration = `[${(r.durationMs / 1000).toFixed(1).padStart(5)}s]`;
            const name = r.evalName.substring(0, 38).padEnd(38);
            const line = ` ${icon} ${name} ${duration} ${status}`;
            console.log(`║${line.padEnd(width)}║`);
        }

        console.log(`╠${border}╣`);

        const resultLine = allPassed
            ? ` Result: ${passCount}/${results.length} PASSED — Architecture Freeze LIFTED`
            : ` Result: ${passCount}/${results.length} PASSED — Freeze REMAINS IN EFFECT`;

        console.log(`║${resultLine.padEnd(width)}║`);
        console.log(`╚${border}╝\n`);

        // 3. Print telemetry log paths for failed evals
        for (const r of results) {
            if (!r.passed) {
                console.log(`  📋 ${r.evalName} telemetry: ${r.telemetryLogPath}`);
                console.log(`     Reason: ${r.assertionResult.reason}`);
            }
        }

        return allPassed ? 0 : 1;
    }
}
