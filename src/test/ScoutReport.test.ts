import * as assert from 'assert';
import { isScoutReport, isCriticReview, ScoutReport, CriticReview } from '../engine/ScoutReport';

suite('ScoutReport Test Suite', () => {

    // ─── ScoutReport Type Guards ──────────────────────────────────────────────

    test('isScoutReport validates a correct full report payload', () => {
        const validReport: any = {
            contractThreadId: 'thread-123',
            explorationObjective: 'Explore ZFS native encryption overhead',
            completedAt: new Date().toISOString(),
            paths: [
                {
                    pathName: 'Path A: Unencrypted',
                    summary: 'No encryption at zpool level',
                    branchName: 'scout/thread-123-pathA',
                    touchedFiles: ['config/pool.json'],
                    estimatedEffort: 2,
                    risks: ['Data not at rest protected'],
                    evidence: ['Runs fast'],
                    blockers: []
                }
            ],
            verdict: 'PATH_A_RECOMMENDED',
            verdictReasoning: 'Performance is paramount here.',
            recommendedBranch: 'scout/thread-123-pathA'
        };

        assert.strictEqual(isScoutReport(validReport), true, 'Should accept valid ScoutReport payload');
    });

    test('isScoutReport rejects payload missing required array fields', () => {
        const invalidReport: any = {
            contractThreadId: 'thread-123',
            explorationObjective: 'Explore ZFS native encryption overhead',
            completedAt: new Date().toISOString(),
            paths: [
                {
                    pathName: 'Path B',
                    summary: 'Missing arrays',
                    branchName: 'scout/thread-123-pathB',
                    // touchedFiles missing
                    estimatedEffort: 5,
                    risks: [],
                    evidence: [],
                    blockers: []
                }
            ],
            verdict: 'PATH_B_RECOMMENDED',
            verdictReasoning: 'Incomplete path',
            recommendedBranch: null
        };

        assert.strictEqual(isScoutReport(invalidReport), false, 'Should reject report where path lacks touchedFiles');
    });

    test('isScoutReport rejects invalid verdict enum', () => {
        const invalidReport: any = {
            contractThreadId: 'thread-123',
            explorationObjective: 'test',
            completedAt: new Date().toISOString(),
            paths: [],
            verdict: 'NOT_A_REAL_VERDICT', // Invalid
            verdictReasoning: 'test',
            recommendedBranch: null
        };

        assert.strictEqual(isScoutReport(invalidReport), false, 'Should reject invalid ScoutVerdict literal');
    });


    // ─── CriticReview Type Guards ─────────────────────────────────────────────

    test('isCriticReview validates a correct review payload', () => {
        const validReview: any = {
            scoutReportId: 'thread-123',
            verdict: 'VALIDATED',
            pathValidations: [
                {
                    pathName: 'Path A: Unencrypted',
                    validated: true,
                    localTestResults: 'FIO tests confirm 5% overhead avoiding encryption',
                    objections: []
                }
            ],
            authorizedPath: 'scout/thread-123-pathA',
            constraints: ['Must ensure application layer encrypts PII'],
            reviewedAt: new Date().toISOString()
        };

        assert.strictEqual(isCriticReview(validReview), true, 'Should accept valid CriticReview payload');
    });

    test('isCriticReview rejects invalid verdict enum', () => {
        const invalidReview: any = {
            scoutReportId: 'thread-123',
            verdict: 'Looks good to me', // Invalid literal
            pathValidations: [],
            authorizedPath: null,
            constraints: [],
            reviewedAt: new Date().toISOString()
        };

        assert.strictEqual(isCriticReview(invalidReview), false, 'Should reject invalid CriticVerdict literal');
    });

    test('isCriticReview safely handles null objects', () => {
        assert.strictEqual(isCriticReview(null), false);
        assert.strictEqual(isCriticReview(undefined), false);
        assert.strictEqual(isCriticReview({}), false);
    });

});
