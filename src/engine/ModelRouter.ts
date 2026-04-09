import * as vscode from 'vscode';
import * as https from 'https';
import * as http from 'http';
import { URL } from 'url';

export class ModelRouter {
    /**
     * unified chat interface routing either to standard OpenAI-compatible endpoints or the Gemini REST API.
     */
    public static async chat(systemInstruction: string, userPrompt: string, overrideModel?: string): Promise<string> {
        const config = vscode.workspace.getConfiguration('autoContinue');
        const localEndpoint = config.get<string>('localModelEndpoint');
        const localName = config.get<string>('localModelName') || 'qwen2.5-coder:32b';
        const apiKey = config.get<string>('geminiApiKey');

        // Priority 1: Local Endpoint (Ollama / vLLM / LM Studio)
        if (localEndpoint && localEndpoint.trim().length > 0) {
            try {
                console.log(`[ModelRouter] Engaging Sovereign Protocol. Trying local inference at ${localEndpoint}...`);
                const response = await this._callLocal(localEndpoint, localName, systemInstruction, userPrompt);
                console.log(`[ModelRouter] Successfully utilized local Sovereign intelligence: ${localName}`);
                return response;
            } catch (e: any) {
                console.warn(`[ModelRouter] Local Endpoint Error: ${e.message}. Falling back to Cloud Infrastructure...`);
            }
        }

        // Priority 2: Gemini Fallback
        if (!apiKey) {
            throw new Error('No local inference available, and Gemini API Key is missing. Check autoContinue settings.');
        }

        console.log(`[ModelRouter] Initiating Cloud Fallback Sequence via Gemini.`);
        return await this._callGemini(apiKey, systemInstruction, userPrompt, overrideModel);
    }

    private static async _callLocal(endpoint: string, model: string, system: string, user: string): Promise<string> {
        return new Promise<string>((resolve, reject) => {
            const urlObj = new URL(endpoint);
            const client = urlObj.protocol === 'https:' ? https : http;

            const payload = JSON.stringify({
                model: model,
                messages: [
                    { role: "system", content: system },
                    { role: "user", content: user }
                ],
                // Basic reasonable params for orchestrator parsing tasks
                temperature: 0.1,
            });

            const req = client.request(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(payload)
                }
            }, (res) => {
                let responseBody = '';
                res.on('data', chunk => responseBody += chunk);
                res.on('end', () => {
                    if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
                        reject(new Error(`Local API returned ${res.statusCode}: ${responseBody}`));
                        return;
                    }
                    try {
                        const parsed = JSON.parse(responseBody);
                        if (parsed.choices && parsed.choices.length > 0) {
                            resolve(parsed.choices[0].message.content);
                        } else {
                            reject(new Error(`Local API returned empty choices array.`));
                        }
                    } catch (e) {
                        reject(new Error("Failed to parse local API response JSON."));
                    }
                });
            });

            req.on('error', reject);
            req.write(payload);
            req.end();
        });
    }

    private static async _callGemini(apiKey: string, system: string, user: string, overrideModel?: string): Promise<string> {
        const payload = JSON.stringify({
            system_instruction: {
                parts: [{ text: system }]
            },
            contents: [{
                parts: [{ text: user }]
            }],
            generationConfig: {
                response_mime_type: "application/json"
            }
        });

        const modelsToTry = overrideModel ? [overrideModel] : [
            'gemini-3.1-pro-preview',
            'gemini-3.1-pro-preview-customtools',
            'gemini-3.1-flash-lite-preview',
            'gemini-3.1-flash-image-preview',
            'gemini-3-pro-preview',
            'gemini-3-pro-image-preview',
            'gemini-3-flash-preview',
            'gemini-2.5-flash',
            'gemini-2.5-pro',
            'gemini-2.0-pro-exp-02-05',
            'gemini-2.0-flash-thinking-exp-01-21',
            'gemini-2.0-flash',
            'gemini-2.0-flash-lite-preview-02-05',
            'gemini-1.5-pro',
            'gemini-1.5-flash',
            'gemini-1.5-flash-8b'
        ];

        for (const model of modelsToTry) {
            try {
                const data = await new Promise<any>((resolve, reject) => {
                    const req = https.request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Content-Length': Buffer.byteLength(payload)
                        }
                    }, (res) => {
                        let responseBody = '';
                        res.on('data', chunk => responseBody += chunk);
                        res.on('end', () => {
                            if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
                                reject(new Error(`API returned ${res.statusCode}: ${responseBody}`));
                                return;
                            }
                            try {
                                resolve(JSON.parse(responseBody));
                            } catch (e) {
                                reject(new Error("Failed to parse Gemini API response JSON."));
                            }
                        });
                    });

                    req.on('error', reject);
                    req.write(payload);
                    req.end();
                });

                if (!data.candidates || data.candidates.length === 0) {
                    throw new Error(`No candidates returned from Gemini API for ${model}.`);
                }

                return data.candidates[0].content.parts[0].text;
            } catch (e: any) {
                console.warn(`[ModelRouter] Gemini Model ${model} failed: ${e.message}. Trying next...`);
            }
        }

        throw new Error(`Cloud Fallback Exhausted: All Gemini models failed. Please check your API key permissions.`);
    }
}
