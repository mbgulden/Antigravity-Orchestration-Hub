/**
 * ScoutReport.ts — Structured output schema for Scout exploration missions.
 *
 * When Jules operates as SCOUT-EXPLORER, the output is not raw code — it's
 * a structured report comparing 2-3 viable paths for an architectural
 * decision. The Critic (Antigravity) consumes this report to decide
 * which path (if any) becomes the implementation plan.
 */

/** A single explored path in the scout report */
export interface ScoutPath {
    pathName: string;
    summary: string;
    branchName: string;
    touchedFiles: string[];
    estimatedEffort: number;
    risks: string[];
    evidence: string[];
    blockers: string[];
}

/** The scout's overall recommendation */
export type ScoutVerdict = 'PATH_A_RECOMMENDED' | 'PATH_B_RECOMMENDED' | 'PATH_C_RECOMMENDED' | 'NO_CLEAR_WINNER' | 'ALL_PATHS_BLOCKED';

/** The critic's validation outcome */
export type CriticVerdict = 'VALIDATED' | 'REJECTED' | 'NEEDS_MORE_DATA' | 'PARTIAL_VALIDATION';

/** The full structured scout report */
export interface ScoutReport {
    contractThreadId: string;
    explorationObjective: string;
    completedAt: string;
    paths: ScoutPath[];
    verdict: ScoutVerdict;
    verdictReasoning: string;
    recommendedBranch: string | null;
}

/** The critic's structured response to a scout report */
export interface CriticReview {
    scoutReportId: string;
    verdict: CriticVerdict;
    pathValidations: {
        pathName: string;
        validated: boolean;
        localTestResults: string;
        objections: string[];
    }[];
    authorizedPath: string | null;
    constraints: string[];
    reviewedAt: string;
}

// ─── Runtime Type Guards ───────────────────────────────────────

/**
 * Validates whether an unknown object fully satisfies the ScoutReport interface.
 */
export function isScoutReport(obj: any): obj is ScoutReport {
    if (!obj || typeof obj !== 'object') return false;
    
    if (typeof obj.contractThreadId !== 'string') return false;
    if (typeof obj.explorationObjective !== 'string') return false;
    if (typeof obj.completedAt !== 'string') return false;
    
    if (!Array.isArray(obj.paths)) return false;
    for (const p of obj.paths) {
        if (!isScoutPath(p)) return false;
    }
    
    const validVerdicts: ScoutVerdict[] = [
        'PATH_A_RECOMMENDED', 'PATH_B_RECOMMENDED', 'PATH_C_RECOMMENDED', 
        'NO_CLEAR_WINNER', 'ALL_PATHS_BLOCKED'
    ];
    if (!validVerdicts.includes(obj.verdict as ScoutVerdict)) return false;

    if (typeof obj.verdictReasoning !== 'string') return false;
    if (obj.recommendedBranch !== null && typeof obj.recommendedBranch !== 'string') return false;

    return true;
}

/**
 * Validates whether an unknown object satisfies the ScoutPath interface.
 */
export function isScoutPath(obj: any): obj is ScoutPath {
    if (!obj || typeof obj !== 'object') return false;

    if (typeof obj.pathName !== 'string') return false;
    if (typeof obj.summary !== 'string') return false;
    if (typeof obj.branchName !== 'string') return false;
    if (!Array.isArray(obj.touchedFiles) || !obj.touchedFiles.every((s: any) => typeof s === 'string')) return false;
    if (typeof obj.estimatedEffort !== 'number') return false;
    if (!Array.isArray(obj.risks) || !obj.risks.every((s: any) => typeof s === 'string')) return false;
    if (!Array.isArray(obj.evidence) || !obj.evidence.every((s: any) => typeof s === 'string')) return false;
    if (!Array.isArray(obj.blockers) || !obj.blockers.every((s: any) => typeof s === 'string')) return false;

    return true;
}

/**
 * Validates whether an unknown object fully satisfies the CriticReview interface.
 */
export function isCriticReview(obj: any): obj is CriticReview {
    if (!obj || typeof obj !== 'object') return false;

    if (typeof obj.scoutReportId !== 'string') return false;
    
    const validVerdicts: CriticVerdict[] = ['VALIDATED', 'REJECTED', 'NEEDS_MORE_DATA', 'PARTIAL_VALIDATION'];
    if (!validVerdicts.includes(obj.verdict as CriticVerdict)) return false;

    if (!Array.isArray(obj.pathValidations)) return false;
    for (const pv of obj.pathValidations) {
        if (!pv || typeof pv !== 'object') return false;
        if (typeof pv.pathName !== 'string') return false;
        if (typeof pv.validated !== 'boolean') return false;
        if (typeof pv.localTestResults !== 'string') return false;
        if (!Array.isArray(pv.objections) || !pv.objections.every((s: any) => typeof s === 'string')) return false;
    }

    if (obj.authorizedPath !== null && typeof obj.authorizedPath !== 'string') return false;
    if (!Array.isArray(obj.constraints) || !obj.constraints.every((s: any) => typeof s === 'string')) return false;
    if (typeof obj.reviewedAt !== 'string') return false;

    return true;
}
