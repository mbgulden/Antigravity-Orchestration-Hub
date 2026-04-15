import type { SessionState, SessionAction } from './SessionTypes';

export interface StallDetectionResult {
    isStalled: boolean;
    reason: string | null;
    stalledTurns: SessionAction[]; // The problematic tail of the conversation
}

export class StallDetector {
    /**
     * Evaluates a SessionState mathematically extracting stall occurrences
     * natively defined by repetition logic or reduction state metrics.
     */
    public static evaluate(sessionState: SessionState): StallDetectionResult {
        const { reducerState, actionLog } = sessionState;

        // Base checks leveraging pre-computed reducer mathematics
        if (reducerState.attemptCount >= 3) {
            return {
                isStalled: true,
                reason: `Similar Command Loop: Attempt count threshold reached (${reducerState.attemptCount} consecutive identical failing actions).`,
                stalledTurns: this._extractTail(actionLog, reducerState.attemptCount)
            };
        }

        if (reducerState.stallTicks >= 3) {
            return {
                isStalled: true,
                reason: `Output Stagnation: Zero progress over ${reducerState.stallTicks} consecutive ticks.`,
                stalledTurns: this._extractTail(actionLog, 4)
            };
        }

        // Rule 3: Error Persistence (Checking exact errors spanning distinct targets)
        const persistenceFound = this._detectErrorPersistence(actionLog);
        if (persistenceFound) {
            return {
                isStalled: true,
                reason: `Error Persistence: The exact same failure signature occurred across multiple iterations.`,
                stalledTurns: this._extractTail(actionLog, 4)
            };
        }

        return {
            isStalled: false,
            reason: null,
            stalledTurns: []
        };
    }

    /**
     * Grabs the last 'n' actions off the trace log to form context.
     */
    private static _extractTail(actionLog: SessionAction[], count: number): SessionAction[] {
        return actionLog.slice(Math.max(actionLog.length - count, 0));
    }

    /**
     * Validates if the exact same error message repeats across distinct attempts,
     * even if the target script or command changed.
     */
    private static _detectErrorPersistence(actionLog: SessionAction[]): boolean {
        let maxPersistence = 1;
        let currentError: string | null = null;
        let currentCount = 0;

        for (const action of actionLog) {
            if (action.result === 'error' && action.errorDetail) {
                if (action.errorDetail === currentError) {
                    currentCount++;
                    if (currentCount > maxPersistence) {
                        maxPersistence = currentCount;
                    }
                } else {
                    currentError = action.errorDetail;
                    currentCount = 1;
                }
            } else if (action.result === 'success') {
                // Wipe consecutive tracking on success
                currentError = null;
                currentCount = 0;
            }
        }

        return maxPersistence >= 3;
    }
}
