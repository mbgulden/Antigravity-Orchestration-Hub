import { ModelRouter } from './ModelRouter';
import type { SessionAction } from './SessionTypes';

export interface ExtractionResult {
    whatWasLearned: string[];
    filesModified: string[];
    antiPatternRule: string; // "Do NOT attempt X because Y"
    nextStepRecommendation: string;
}

export class ContextExtractor {
    /**
     * Performs an AI-powered autopsy on the failed execution log.
     * Expects a strict JSON ExtractionResult matching the interface constraints.
     */
    public static async performAutopsy(stalledTurns: SessionAction[]): Promise<ExtractionResult> {
        const systemInstruction = `You are the CORE-LOGIC-PLANNER functioning as a Forensic Evaluator. 
An autonomous agent has stalled and entered a logic loop. 
Your objective is to read its most recent action log (which resulted in failures), determine what it did wrong, and output an extraction autopsy object in STRICT JSON format. 

You MUST NOT output markdown, prose, or code blocks. ONLY raw JSON.
The JSON must adhere exactly to this schema:
{
    "whatWasLearned": ["array of programmatic facts learned (e.g. 'DB is locked', 'Command X doesn't support arg Y')"],
    "filesModified": ["array of files the agent was actively interacting with"],
    "antiPatternRule": "A singular, strict imperative instruction explicitly forbidding the agent from repeating the mistake. E.g., 'Do NOT attempt to use fs.readFileSync on the DB; you MUST use the /api endpoint.'",
    "nextStepRecommendation": "A short sentence advising the newly spawned replacement agent on what its immediate next step should be."
}`;

        const userPayload = `Analyze the following failed execution log and extract the strict JSON autopsy:\n\n${JSON.stringify(stalledTurns, null, 2)}`;

        try {
            let responseText = await ModelRouter.chat(systemInstruction, userPayload);
            responseText = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();

            const parsedResult = JSON.parse(responseText) as Partial<ExtractionResult>;

            // Strict Validation Structure
            if (!parsedResult.antiPatternRule || !parsedResult.nextStepRecommendation) {
                throw new Error("Missing required top-level string outputs in extraction JSON.");
            }

            if (!Array.isArray(parsedResult.whatWasLearned) || !Array.isArray(parsedResult.filesModified)) {
                throw new Error("Missing required array outputs in extraction JSON.");
            }

            return parsedResult as ExtractionResult;

        } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : String(e);
            console.error(`[ContextExtractor] Autopsy generation failed: ${msg}`);
            // Hard crash the extraction bubble rather than recursively repeating it.
            throw new Error(`Autopsy Generation Failed: ${msg}`);
        }
    }
}
