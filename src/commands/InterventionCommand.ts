import * as vscode from 'vscode';
import { InterventionManager, InterventionClass, InterventionRequest } from '../engine/InterventionManager';
import { SessionTracker } from '../engine/SessionTracker';

/**
 * Registers the `antigravity.intervention` VS Code command.
 *
 * Opens a quick-pick dialog for the operator to select the intervention
 * class (Halt and Amend or Architectural Spire), then collects the
 * required metadata and dispatches to InterventionManager.
 *
 * Golden Rule: Never chat with the worker while it's holding a wrench.
 * Corrections go through the Source of Truth, not through the chat window.
 */
export function registerInterventionCommand(
    context: vscode.ExtensionContext,
    interventionManager: InterventionManager,
    sessionTracker: SessionTracker
): vscode.Disposable {
    return vscode.commands.registerCommand('antigravity.intervention', async () => {

        // Step 1: Pick the intervention class
        const picked = await vscode.window.showQuickPick(
            [
                {
                    label: '🔧 Halt and Amend',
                    description: 'Minor correction — amend the Source of Truth, then restart',
                    value: 'HALT_AND_AMEND' as InterventionClass
                },
                {
                    label: '🏗️ Architectural Spire',
                    description: 'Major scope expansion — freeze the floor, brainstorm in isolation',
                    value: 'ARCHITECTURAL_SPIRE' as InterventionClass
                }
            ],
            { placeHolder: 'What kind of intervention?' }
        );

        if (!picked) { return; } // User cancelled

        const interventionClass = picked.value;

        // Step 2: Collect the reason
        const reason = await vscode.window.showInputBox({
            prompt: 'Why are you intervening? (This is persisted to the lineage record)',
            placeHolder: 'e.g., "Use V2 API endpoint instead of V1" or "Redesign as microservice"',
            ignoreFocusOut: true
        });

        if (!reason) { return; } // User cancelled

        // Step 3: Branch on intervention class
        if (interventionClass === 'HALT_AND_AMEND') {
            await _handleHaltAndAmend(interventionManager, sessionTracker, reason);
        } else {
            await _handleArchitecturalSpire(interventionManager, reason);
        }
    });
}

/**
 * Handles the Halt and Amend flow: lets the operator select which
 * sessions to halt and provide the amendment.
 */
async function _handleHaltAndAmend(
    interventionManager: InterventionManager,
    sessionTracker: SessionTracker,
    reason: string
): Promise<void> {
    // Show active sessions for selection
    const activeSessions = sessionTracker.getActiveSessions();

    if (activeSessions.length === 0) {
        vscode.window.showWarningMessage('[Antigravity] No active sessions to halt.');
        return;
    }

    const sessionPicks = activeSessions.map(s => ({
        label: `${s.agentRole} (${s.sessionId.substring(0, 8)})`,
        description: `Status: ${s.status} — Thread: ${s.contractThreadId}`,
        sessionId: s.sessionId,
        picked: true
    }));

    const selected = await vscode.window.showQuickPick(sessionPicks, {
        placeHolder: 'Select session(s) to halt (all selected by default)',
        canPickMany: true
    });

    if (!selected || selected.length === 0) { return; }

    // Collect the amendment text
    const amendment = await vscode.window.showInputBox({
        prompt: 'What did you change in the Source of Truth?',
        placeHolder: 'e.g., "Changed API endpoint from V1 to V2 in deployment_standard.md"',
        ignoreFocusOut: true
    });

    const request: InterventionRequest = {
        class: 'HALT_AND_AMEND',
        targetSessionIds: selected.map(s => s.sessionId),
        reason,
        amendment: amendment || undefined
    };

    await interventionManager.initiateIntervention(request);
}

/**
 * Handles the Architectural Spire flow: freezes the entire floor and
 * prompts for the new high-level objective.
 */
async function _handleArchitecturalSpire(
    interventionManager: InterventionManager,
    reason: string
): Promise<void> {
    const newObjective = await vscode.window.showInputBox({
        prompt: 'What is the new high-level objective? (This becomes the Scout brainstorming prompt)',
        placeHolder: 'e.g., "Redesign the ingress layer as an enterprise-grade microservice"',
        ignoreFocusOut: true
    });

    if (!newObjective) { return; }

    const request: InterventionRequest = {
        class: 'ARCHITECTURAL_SPIRE',
        targetSessionIds: [], // Spire freezes ALL active sessions
        reason,
        newObjective
    };

    await interventionManager.initiateIntervention(request);
}
