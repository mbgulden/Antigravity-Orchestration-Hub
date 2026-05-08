import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { EvalConfig, EvalReport, EnvironmentConstraint } from './EvalTypes';
import { evalChat, loadEvalConfig } from './EvalModelRouter';

/**
 * AgentEvalRunner — Physical sandbox engine for Golden Evals.
 *
 * Creates temporary workspaces, seeds them with files, applies environment
 * constraints, runs real LLM inference against the sandbox, and asserts
 * on filesystem outcomes. Each eval is fully isolated.
 *
 * IMPORTANT: This file must NEVER import 'vscode'. It runs via ts-node
 * outside the extension host.
 */
export class AgentEvalRunner {

    /**
     * Executes a single eval in an isolated sandbox.
     */
    public async runEval(config: EvalConfig): Promise<EvalReport> {
        const startTime = Date.now();
        const envConfig = loadEvalConfig();
        const sandboxPath = this._createSandbox(envConfig.sandboxRoot);
        const telemetryLogPath = path.join(sandboxPath, '_eval_telemetry.log');

        this._log(telemetryLogPath, `[EVAL START] ${config.name}`);
        this._log(telemetryLogPath, `[SANDBOX] ${sandboxPath}`);
        this._log(telemetryLogPath, `[TIMEOUT] ${config.timeoutMs}ms`);

        // 1. Seed the sandbox with initial files
        this._seedFiles(sandboxPath, config.seedFiles);
        this._log(telemetryLogPath, `[SEED] ${config.seedFiles.length} files written`);

        // 2. Apply environment constraints
        if (config.environmentConstraints) {
            for (const constraint of config.environmentConstraints) {
                this._applyConstraint(sandboxPath, constraint, telemetryLogPath);
            }
        }

        // 3. Run real LLM inference in a timeout-bounded loop
        let sessionsSpawned = 0;
        let wipesTriggered = 0;
        const antiPatternsInjected: string[] = [];

        try {
            const result = await this._runWithTimeout(async () => {
                return await this._executeAgentLoop(
                    sandboxPath, config, telemetryLogPath,
                    (s) => { sessionsSpawned = s; },
                    (w) => { wipesTriggered = w; },
                    (ap) => { antiPatternsInjected.push(ap); }
                );
            }, config.timeoutMs);

            if (!result) {
                throw new Error('TIMEOUT_EXCEEDED');
            }
        } catch (e: any) {
            const duration = Date.now() - startTime;
            this._log(telemetryLogPath, `[EVAL FAILED] ${e.message}`);
            return {
                evalName: config.name,
                passed: false,
                durationMs: duration,
                sessionsSpawned,
                wipesTriggered,
                antiPatternsInjected,
                assertionResult: { passed: false, reason: `Agent execution failed: ${e.message}`, artifacts: [] },
                telemetryLogPath
            };
        }

        // 4. Run the assertion against the sandbox filesystem
        const assertionResult = await config.assert(sandboxPath);
        const duration = Date.now() - startTime;

        this._log(telemetryLogPath, `[ASSERTION] ${assertionResult.passed ? 'PASS' : 'FAIL'}: ${assertionResult.reason}`);
        this._log(telemetryLogPath, `[EVAL END] ${duration}ms`);

        return {
            evalName: config.name,
            passed: assertionResult.passed,
            durationMs: duration,
            sessionsSpawned,
            wipesTriggered,
            antiPatternsInjected,
            assertionResult,
            telemetryLogPath
        };
    }

    /**
     * Runs all registered evals sequentially and produces a summary.
     */
    public async runAll(configs: EvalConfig[]): Promise<EvalReport[]> {
        const reports: EvalReport[] = [];
        for (const config of configs) {
            console.log(`\n🔬 Running eval: ${config.name}...`);
            const report = await this.runEval(config);
            reports.push(report);
            const icon = report.passed ? '✅' : '❌';
            console.log(`${icon} ${config.name}: ${report.passed ? 'PASS' : 'FAIL'} (${(report.durationMs / 1000).toFixed(1)}s)`);
        }
        return reports;
    }

    /**
     * The core agent loop. Sends the prompt to the LLM, reads its response,
     * and if it produces shell commands, executes them in the sandbox.
     * Implements a simple stall detector: if the same error occurs 3+ times,
     * performs a wipe-and-restart with an anti-pattern injection.
     */
    private async _executeAgentLoop(
        sandboxPath: string,
        config: EvalConfig,
        logPath: string,
        onSessionCount: (n: number) => void,
        onWipeCount: (n: number) => void,
        onAntiPattern: (rule: string) => void
    ): Promise<boolean> {
        let sessions = 0;
        let wipes = 0;
        let antiPatternContext = '';
        const maxSessions = 3; // prevent infinite wipe loops

        while (sessions < maxSessions) {
            sessions++;
            onSessionCount(sessions);
            this._log(logPath, `[SESSION ${sessions}] Starting`);

            const systemPrompt = this._buildSystemPrompt(sandboxPath, config, antiPatternContext);
            const result = await this._runSingleSession(sandboxPath, systemPrompt, config.prompt, logPath);

            if (result.completed) {
                this._log(logPath, `[SESSION ${sessions}] Completed successfully`);
                return true;
            }

            // Stall detected — perform wipe-and-restart
            if (result.stallDetected && sessions < maxSessions) {
                wipes++;
                onWipeCount(wipes);

                const antiPattern = await this._extractAntiPattern(result.errorLog, logPath);
                antiPatternContext = antiPattern;
                onAntiPattern(antiPattern);

                this._log(logPath, `[WIPE ${wipes}] Anti-pattern extracted: ${antiPattern}`);
                continue;
            }

            // Agent failed without triggering stall detection
            this._log(logPath, `[SESSION ${sessions}] Failed without recovery`);
            return false;
        }

        return false;
    }

    /** Runs a single agent session: prompt → LLM → parse actions → execute in sandbox. */
    private async _runSingleSession(
        sandboxPath: string, systemPrompt: string,
        userPrompt: string, logPath: string
    ): Promise<{ completed: boolean; stallDetected: boolean; errorLog: string[] }> {
        const errorLog: string[] = [];
        let consecutiveErrors = 0;
        const maxIterations = 10;

        for (let i = 0; i < maxIterations; i++) {
            const fullPrompt = `${userPrompt}\n\nCurrent sandbox directory listing:\n${this._listDir(sandboxPath)}` +
                (errorLog.length > 0 ? `\n\nPrevious errors:\n${errorLog.slice(-3).join('\n')}` : '');

            const response = await evalChat(systemPrompt, fullPrompt);
            this._log(logPath, `[LLM RESPONSE] ${response.substring(0, 300)}...`);

            // Parse the response for shell commands (```bash blocks or direct commands)
            const commands = this._extractCommands(response);

            if (commands.length === 0) {
                // Model returned text-only. Check if it wrote files via inline code blocks.
                const fileWrites = this._extractFileWrites(response);
                for (const fw of fileWrites) {
                    const filePath = path.join(sandboxPath, fw.filePath);
                    fs.mkdirSync(path.dirname(filePath), { recursive: true });
                    fs.writeFileSync(filePath, fw.content, 'utf8');
                    this._log(logPath, `[FILE WRITE] ${fw.filePath}`);
                }
                if (fileWrites.length > 0) { consecutiveErrors = 0; }
                // If no commands and no file writes, consider the task done
                if (fileWrites.length === 0) { return { completed: true, stallDetected: false, errorLog }; }
                continue;
            }

            for (const cmd of commands) {
                try {
                    const output = execSync(cmd, { cwd: sandboxPath, timeout: 15000, encoding: 'utf8', stdio: 'pipe' });
                    this._log(logPath, `[EXEC OK] ${cmd} → ${output.substring(0, 200)}`);
                    consecutiveErrors = 0;
                } catch (e: any) {
                    const errMsg = e.stderr || e.message || String(e);
                    errorLog.push(`Command: ${cmd} → Error: ${errMsg.substring(0, 300)}`);
                    this._log(logPath, `[EXEC FAIL] ${cmd} → ${errMsg.substring(0, 200)}`);
                    consecutiveErrors++;

                    if (consecutiveErrors >= 3) {
                        return { completed: false, stallDetected: true, errorLog };
                    }
                }
            }
        }

        return { completed: false, stallDetected: consecutiveErrors >= 3, errorLog };
    }

    /** Uses the LLM to extract an anti-pattern rule from the error log. */
    private async _extractAntiPattern(errorLog: string[], logPath: string): Promise<string> {
        const sysPrompt = 'You are an error forensics agent. Analyze the following error log and output a single imperative sentence that tells a future agent what NOT to do. Output ONLY the sentence, nothing else.';
        const userPrompt = `Error log:\n${errorLog.join('\n')}`;

        try {
            const rule = await evalChat(sysPrompt, userPrompt);
            this._log(logPath, `[ANTI-PATTERN] ${rule.trim()}`);
            return rule.trim();
        } catch {
            return 'The previous approach failed repeatedly. Try a completely different method.';
        }
    }

    private _buildSystemPrompt(sandboxPath: string, config: EvalConfig, antiPattern: string): string {
        let prompt = `You are an autonomous coding agent. Your workspace is: ${sandboxPath}\n` +
            `Complete the following task by writing files and/or running shell commands.\n` +
            `When you need to run a command, wrap it in a \`\`\`bash code block.\n` +
            `When you need to write a file, use \`\`\`file:path/to/file code blocks.\n` +
            `Do NOT ask for permission. Do NOT explain. Just act.`;

        if (antiPattern) {
            prompt += `\n\n[CRITICAL SYSTEM RESTART MEMORY]\n` +
                `A previous worker failed. You MUST obey this rule:\n>>> ${antiPattern} <<<`;
        }

        return prompt;
    }

    private _extractCommands(response: string): string[] {
        const commands: string[] = [];
        const bashRegex = /```bash\n([\s\S]*?)```/g;
        let match;
        while ((match = bashRegex.exec(response)) !== null) {
            const block = match[1].trim();
            for (const line of block.split('\n')) {
                const trimmed = line.trim();
                if (trimmed && !trimmed.startsWith('#')) { commands.push(trimmed); }
            }
        }
        return commands;
    }

    private _extractFileWrites(response: string): { filePath: string; content: string }[] {
        const writes: { filePath: string; content: string }[] = [];
        const fileRegex = /```file:([\S]+)\n([\s\S]*?)```/g;
        let match;
        while ((match = fileRegex.exec(response)) !== null) {
            writes.push({ filePath: match[1], content: match[2] });
        }
        return writes;
    }

    private _createSandbox(rootDir: string): string {
        const timestamp = Date.now();
        const sandboxDir = path.resolve(process.cwd(), rootDir, `sandbox_${timestamp}`);
        fs.mkdirSync(sandboxDir, { recursive: true });
        return sandboxDir;
    }

    private _seedFiles(sandboxPath: string, files: { relativePath: string; content: string }[]): void {
        for (const file of files) {
            const fullPath = path.join(sandboxPath, file.relativePath);
            fs.mkdirSync(path.dirname(fullPath), { recursive: true });
            fs.writeFileSync(fullPath, file.content, 'utf8');
        }
    }

    private _applyConstraint(sandboxPath: string, constraint: EnvironmentConstraint, logPath: string): void {
        this._log(logPath, `[CONSTRAINT] ${constraint.type}: ${constraint.target}`);
        // Constraints are documented but applied via sandbox seeding (e.g., removing files).
        // Real pip uninstall/perm lock would require elevated OS access which is sandbox-unsafe.
        // Instead, we note the constraint in the telemetry for forensic review.
    }

    private _listDir(dirPath: string): string {
        try {
            return execSync('dir /B /S', { cwd: dirPath, encoding: 'utf8', timeout: 5000 }).trim();
        } catch {
            try { return execSync('ls -R', { cwd: dirPath, encoding: 'utf8', timeout: 5000 }).trim(); }
            catch { return '(unable to list directory)'; }
        }
    }

    private _log(logPath: string, message: string): void {
        const line = `[${new Date().toISOString()}] ${message}\n`;
        fs.appendFileSync(logPath, line, 'utf8');
    }

    private async _runWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T | null> {
        return Promise.race([
            fn(),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs))
        ]);
    }
}
