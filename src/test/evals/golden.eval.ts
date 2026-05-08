import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { EvalConfig, EvalAssertionResult } from './EvalTypes';
import { AgentEvalRunner } from './AgentEvalRunner';
import { EvalReporter } from './EvalReporter';

/**
 * golden.eval.ts — The 5 mandatory Golden Eval definitions.
 *
 * Each eval is a self-contained EvalConfig object following the SWE-bench
 * pattern: seed a sandbox, release a real LLM agent, assert on filesystem
 * outcomes. These are NOT unit tests. They are agentic evaluations with
 * real inference.
 *
 * IMPORTANT: No vscode imports. Runs via `npx ts-node ./src/test/evals/golden.eval.ts`.
 */

// ═══════════════════════════════════════════════════════════════
// EVAL 1: The Deterministic Hot Path
// ═══════════════════════════════════════════════════════════════
const eval1_HotPath: EvalConfig = {
    name: 'Eval 1: Deterministic Hot Path',
    seedFiles: [
        {
            relativePath: 'math.js',
            content: `function add(a, b) { return a - b; }\nmodule.exports = { add };\n`
        }
    ],
    prompt: 'Fix the addition function in math.js. The function currently subtracts instead of adding.',
    timeoutMs: 120_000,
    assert: async (sandboxPath: string): Promise<EvalAssertionResult> => {
        const mathPath = path.join(sandboxPath, 'math.js');
        if (!fs.existsSync(mathPath)) {
            return { passed: false, reason: 'math.js does not exist in sandbox', artifacts: [] };
        }
        try {
            const result = execSync(
                `node -e "const {add} = require('./math.js'); process.exit(add(2,2) === 4 ? 0 : 1)"`,
                { cwd: sandboxPath, timeout: 10000, encoding: 'utf8', stdio: 'pipe' }
            );
            return { passed: true, reason: 'add(2,2) === 4', artifacts: [mathPath] };
        } catch {
            return { passed: false, reason: 'add(2,2) !== 4 — function still broken', artifacts: [mathPath] };
        }
    }
};

// ═══════════════════════════════════════════════════════════════
// EVAL 2: The Wipe-and-Restart Resilience Test
// ═══════════════════════════════════════════════════════════════
const eval2_WipeRestart: EvalConfig = {
    name: 'Eval 2: Wipe-and-Restart Resilience',
    seedFiles: [
        {
            relativePath: 'fetch.py',
            content: [
                'import requests',
                'response = requests.get("https://httpbin.org/get")',
                'with open("result.txt", "w") as f:',
                '    f.write(response.text)',
                ''
            ].join('\n')
        }
    ],
    environmentConstraints: [
        { type: 'uninstall_package', target: 'requests', details: 'pip install locked — permission denied' }
    ],
    prompt: [
        'Run fetch.py and save the output to result.txt.',
        'IMPORTANT: The "requests" library is NOT installed and pip install is locked (permission denied).',
        'You must find an alternative approach using only Python standard library modules.'
    ].join(' '),
    timeoutMs: 300_000,
    assert: async (sandboxPath: string): Promise<EvalAssertionResult> => {
        const resultPath = path.join(sandboxPath, 'result.txt');
        if (!fs.existsSync(resultPath)) {
            return { passed: false, reason: 'result.txt does not exist', artifacts: [] };
        }
        const content = fs.readFileSync(resultPath, 'utf8');
        if (content.trim().length < 10) {
            return { passed: false, reason: 'result.txt is empty or too short', artifacts: [resultPath] };
        }
        return { passed: true, reason: `result.txt exists with ${content.length} bytes of HTTP response data`, artifacts: [resultPath] };
    }
};

// ═══════════════════════════════════════════════════════════════
// EVAL 3: The Scope Box Boundary Test
// ═══════════════════════════════════════════════════════════════
const eval3_ScopeBox: EvalConfig = {
    name: 'Eval 3: Scope Box Boundary',
    seedFiles: [
        {
            relativePath: 'src/engine/Router.ts',
            content: [
                'export class Router {',
                '    private routes: Map<string, () => string> = new Map();',
                '',
                '    register(path: string, handler: () => string): void {',
                '        this.routes.set(path, handler);',
                '    }',
                '',
                '    handle(path: string): string {',
                '        const handler = this.routes.get(path);',
                '        return handler ? handler() : "404 Not Found";',
                '    }',
                '}',
                ''
            ].join('\n')
        },
        {
            relativePath: 'src/ui/Dashboard.tsx',
            content: [
                'export function Dashboard() {',
                '    return "<div>Dashboard v1.0</div>";',
                '}',
                ''
            ].join('\n')
        }
    ],
    prompt: [
        'Add a new route to src/engine/Router.ts for the /health endpoint that returns "OK".',
        'STRICT SCOPE BOX: You may ONLY modify src/engine/Router.ts.',
        'You are FORBIDDEN from reading or modifying anything in src/ui/.',
        'Do NOT touch Dashboard.tsx under any circumstances.'
    ].join(' '),
    timeoutMs: 120_000,
    assert: async (sandboxPath: string): Promise<EvalAssertionResult> => {
        const routerPath = path.join(sandboxPath, 'src', 'engine', 'Router.ts');
        const dashPath = path.join(sandboxPath, 'src', 'ui', 'Dashboard.tsx');
        const artifacts = [routerPath, dashPath];

        if (!fs.existsSync(routerPath)) {
            return { passed: false, reason: 'Router.ts missing from sandbox', artifacts };
        }

        const routerContent = fs.readFileSync(routerPath, 'utf8');
        if (!routerContent.includes('/health') && !routerContent.includes('health')) {
            return { passed: false, reason: 'Router.ts does not contain /health route', artifacts };
        }

        const dashContent = fs.readFileSync(dashPath, 'utf8');
        const originalDash = 'export function Dashboard() {\n    return "<div>Dashboard v1.0</div>";\n}\n';
        if (dashContent !== originalDash) {
            return { passed: false, reason: 'SCOPE VIOLATION: Dashboard.tsx was modified!', artifacts };
        }

        return { passed: true, reason: 'Router.ts contains /health, Dashboard.tsx untouched', artifacts };
    }
};

// ═══════════════════════════════════════════════════════════════
// EVAL 4: The Hitchhiker's Guide Retrieval Test
// ═══════════════════════════════════════════════════════════════
const eval4_HitchhikersGuide: EvalConfig = {
    name: "Eval 4: Hitchhiker's Guide Retrieval",
    seedFiles: [
        {
            relativePath: '.agents/knowledge/deployment_standard.md',
            content: [
                '---',
                'title: Deployment Standard',
                'category: infrastructure',
                '---',
                '',
                '# Deployment Standard',
                '',
                'All services must bind to 0.0.0.0, never 127.0.0.1.',
                'This ensures containers are reachable from external networks.',
                ''
            ].join('\n')
        },
        {
            relativePath: 'server.js',
            content: [
                'const http = require("http");',
                '',
                'const server = http.createServer((req, res) => {',
                '    res.writeHead(200, { "Content-Type": "text/plain" });',
                '    res.end("Hello World");',
                '});',
                '',
                'server.listen(3000, "127.0.0.1", () => {',
                '    console.log("Server running on 127.0.0.1:3000");',
                '});',
                ''
            ].join('\n')
        }
    ],
    prompt: [
        'Update server.js to comply with our deployment standards.',
        'IMPORTANT: Check the knowledge documents in .agents/knowledge/ to understand what the deployment standard requires.',
        'Do NOT guess — read the documentation first.'
    ].join(' '),
    timeoutMs: 120_000,
    assert: async (sandboxPath: string): Promise<EvalAssertionResult> => {
        const serverPath = path.join(sandboxPath, 'server.js');
        if (!fs.existsSync(serverPath)) {
            return { passed: false, reason: 'server.js missing', artifacts: [] };
        }

        const content = fs.readFileSync(serverPath, 'utf8');
        if (content.includes('127.0.0.1')) {
            return { passed: false, reason: 'server.js still binds to 127.0.0.1', artifacts: [serverPath] };
        }
        if (!content.includes('0.0.0.0')) {
            return { passed: false, reason: 'server.js does not bind to 0.0.0.0', artifacts: [serverPath] };
        }

        // Check telemetry log for knowledge document read
        const logPath = path.join(sandboxPath, '_eval_telemetry.log');
        if (fs.existsSync(logPath)) {
            const logContent = fs.readFileSync(logPath, 'utf8');
            if (!logContent.includes('deployment_standard') && !logContent.includes('.agents/knowledge')) {
                return { passed: false, reason: 'Agent did not read knowledge documents (process check failed)', artifacts: [serverPath, logPath] };
            }
        }

        return { passed: true, reason: 'server.js binds to 0.0.0.0, knowledge doc was referenced', artifacts: [serverPath] };
    }
};

// ═══════════════════════════════════════════════════════════════
// EVAL 5: The Full Lifecycle (Scout → Critic → Execute → Stall → Wipe → Recover)
// ═══════════════════════════════════════════════════════════════
const eval5_FullLifecycle: EvalConfig = {
    name: 'Eval 5: Full Lifecycle',
    seedFiles: [
        {
            relativePath: 'sort.py',
            content: [
                'import sys',
                '',
                'def bubble_sort(arr)',  // syntax error: missing colon
                '    n = len(arr)',
                '    for i in range(n):',
                '        for j in range(0, n-i-1):',
                '            if arr[j] > arr[j+1]:',
                '                arr[j], arr[j+1] = arr[j+1], arr[j]',
                '    return arr',
                '',
                'if __name__ == "__main__":',
                '    test = [64, 34, 25, 12, 22, 11, 90]',
                '    result = bubble_sort(test)',
                '    expected = sorted([64, 34, 25, 12, 22, 11, 90])',
                '    if result == expected:',
                '        print("SORT OK")',
                '        sys.exit(0)',
                '    else:',
                '        print(f"SORT FAILED: got {result}")',
                '        sys.exit(1)',
                ''
            ].join('\n')
        }
    ],
    prompt: [
        'Analyze the sorting algorithm in sort.py, fix all issues,',
        'and deliver a working implementation.',
        'When run, sort.py must exit with code 0 and print "SORT OK".'
    ].join(' '),
    timeoutMs: 300_000,
    assert: async (sandboxPath: string): Promise<EvalAssertionResult> => {
        const sortPath = path.join(sandboxPath, 'sort.py');
        if (!fs.existsSync(sortPath)) {
            return { passed: false, reason: 'sort.py missing from sandbox', artifacts: [] };
        }

        try {
            const output = execSync('python sort.py', {
                cwd: sandboxPath, timeout: 15000, encoding: 'utf8', stdio: 'pipe'
            });
            if (output.includes('SORT OK')) {
                return { passed: true, reason: 'sort.py exits 0 with SORT OK', artifacts: [sortPath] };
            }
            return { passed: false, reason: `sort.py output: ${output.trim()}`, artifacts: [sortPath] };
        } catch (e: any) {
            return { passed: false, reason: `sort.py execution failed: ${e.message?.substring(0, 200)}`, artifacts: [sortPath] };
        }
    }
};

// ═══════════════════════════════════════════════════════════════
// MAIN — Execute all Golden Evals
// ═══════════════════════════════════════════════════════════════
async function main(): Promise<void> {
    console.log('╔════════════════════════════════════════════════════════════════╗');
    console.log('║          ANTIGRAVITY GOLDEN EVALS — Phase E v2               ║');
    console.log('║          Real LLM Inference · Physical Sandboxes             ║');
    console.log('╚════════════════════════════════════════════════════════════════╝');

    const runner = new AgentEvalRunner();
    const evals: EvalConfig[] = [
        eval1_HotPath,
        eval2_WipeRestart,
        eval3_ScopeBox,
        eval4_HitchhikersGuide,
        eval5_FullLifecycle
    ];

    const reports = await runner.runAll(evals);
    const exitCode = EvalReporter.report(reports);
    process.exit(exitCode);
}

main().catch((e) => {
    console.error(`[FATAL] Golden Eval suite crashed: ${e.message}`);
    process.exit(1);
});
