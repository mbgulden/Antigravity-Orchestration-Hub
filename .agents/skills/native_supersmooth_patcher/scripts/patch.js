const path = require('path');
const engine = require('../src/engine.js');

console.log('[Native Patcher] Starting Supersmooth environment verification...');

try {
    const status = engine.collectStatus({});
    console.log(`[Native Patcher] Current detected state: ${status.overallState}`);

    if (status.overallState === 'unpatched' || status.overallState === 'missing' || status.overallState === 'mixed') {
        console.log('[Native Patcher] Environment needs patching. Applying patches now...');
        const result = engine.applyPatch({ force: true });
        if (result.ok) {
            console.log('[Native Patcher] Patches applied successfully.');
        } else {
            console.error(`[Native Patcher] Failed to apply patches: ${result.message}`);
        }
    } else if (status.overallState === 'patched') {
        console.log('[Native Patcher] Environment is already fully patched. No action required.');
    } else {
        console.log(`[Native Patcher] Unrecognized state or legacy patch detected (${status.overallState}). Skipping.`);
    }
} catch (e) {
    console.error(`[Native Patcher] Fatal error during patch verification: ${e.message}`);
}
