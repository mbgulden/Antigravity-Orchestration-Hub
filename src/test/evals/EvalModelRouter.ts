import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';

/**
 * EvalModelRouter — Standalone LLM inference client for Golden Evals.
 *
 * Replicates the core Gemini API call logic from the production ModelRouter
 * but reads configuration from `.env.test` instead of `vscode.workspace`.
 * This allows the eval harness to run via `ts-node` outside the VS Code
 * extension host without importing the `vscode` module.
 *
 * Why not just import ModelRouter? Because ModelRouter imports vscode at
 * the top level, and `ts-node` would crash with ERR_MODULE_NOT_FOUND.
 */

interface EnvTestConfig {
    provider: string;
    modelId: string;
    apiKey: string;
    sandboxRoot: string;
    timeoutDefaultMs: number;
    cleanupAfter: boolean;
}

let _cachedConfig: EnvTestConfig | null = null;

/**
 * Parses the `.env.test` file into a typed config object.
 * Caches the result so the file is only read once per process.
 */
export function loadEvalConfig(): EnvTestConfig {
    if (_cachedConfig) { return _cachedConfig; }

    const envPath = path.resolve(process.cwd(), '.env.test');
    if (!fs.existsSync(envPath)) {
        throw new Error(
            `[EvalModelRouter] .env.test not found at ${envPath}. ` +
            `Create it with EVAL_API_KEY, EVAL_MODEL_ID, etc.`
        );
    }

    const raw = fs.readFileSync(envPath, 'utf8');
    const vars: Record<string, string> = {};

    for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) { continue; }
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) { continue; }
        const key = trimmed.substring(0, eqIdx).trim();
        const value = trimmed.substring(eqIdx + 1).trim();
        vars[key] = value;
    }

    _cachedConfig = {
        provider: vars['EVAL_MODEL_PROVIDER'] || 'gemini',
        modelId: vars['EVAL_MODEL_ID'] || 'gemini-2.0-flash',
        apiKey: vars['EVAL_API_KEY'] || '',
        sandboxRoot: vars['EVAL_SANDBOX_ROOT'] || '.antigravity/evals',
        timeoutDefaultMs: parseInt(vars['EVAL_TIMEOUT_DEFAULT_MS'] || '120000', 10),
        cleanupAfter: vars['EVAL_CLEANUP_AFTER'] !== 'false'
    };

    if (!_cachedConfig.apiKey || _cachedConfig.apiKey === '<your-key>') {
        throw new Error(
            `[EvalModelRouter] EVAL_API_KEY is not set in .env.test. ` +
            `Real LLM inference is required for Golden Evals.`
        );
    }

    return _cachedConfig;
}

/**
 * Sends a chat request to the configured Gemini model and returns
 * the raw text response. No tool calling — just system + user → text.
 */
export async function evalChat(systemPrompt: string, userPrompt: string): Promise<string> {
    const config = loadEvalConfig();

    if (config.provider !== 'gemini') {
        throw new Error(`[EvalModelRouter] Only 'gemini' provider is supported. Got: ${config.provider}`);
    }

    const payload = JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }]
    });

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.modelId}:generateContent?key=${config.apiKey}`;

    const data = await new Promise<any>((resolve, reject) => {
        const req = https.request(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
            }
        }, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
                    reject(new Error(`Gemini API ${res.statusCode}: ${body.substring(0, 500)}`));
                    return;
                }
                try {
                    resolve(JSON.parse(body));
                } catch {
                    reject(new Error('Failed to parse Gemini API response JSON.'));
                }
            });
        });

        req.on('error', reject);
        req.write(payload);
        req.end();
    });

    if (!data.candidates || data.candidates.length === 0) {
        throw new Error(`No candidates returned from Gemini ${config.modelId}.`);
    }

    return data.candidates[0].content.parts[0].text;
}
