const fs = require('fs');

const contextTrackerPath = 'src/engine/ContextTracker.ts';
let content = fs.readFileSync(contextTrackerPath, 'utf8');

const conflictBlock = `<<<<<<< HEAD
    public getEstimatedTokens(): number {
=======
    /**
     * Returns the current estimated token count for this session.
     * Read-only accessor — does not mutate internal state.
     * Used by OrchestratorAgent to feed token burn data into SessionTracker.
     */
    public getCurrentTokenCount(): number {
>>>>>>> origin/feat/hub-and-spoke-isolation`;

const resolution = `    /**
     * Returns the current estimated token count for this session.
     * Read-only accessor — does not mutate internal state.
     * Used by OrchestratorAgent to feed token burn data into SessionTracker.
     */
    public getCurrentTokenCount(): number {`;

if (content.includes(conflictBlock)) {
    content = content.replace(conflictBlock, resolution);
    fs.writeFileSync(contextTrackerPath, content, 'utf8');
    console.log('Resolved ContextTracker.ts conflicts');
} else {
    console.log('Conflict block not found in ContextTracker.ts!');
}
