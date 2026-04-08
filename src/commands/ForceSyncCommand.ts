import * as vscode from 'vscode';
import { SyncEngine } from '../engine/SyncEngine';

/**
 * Registers the "Force Sync" command that triggers an immediate
 * selective bidirectional sync of conversation artifacts.
 *
 * Shows post-sync stats so the user knows what was transferred.
 */
export function registerForceSyncCommand(
    context: vscode.ExtensionContext,
    syncEngine: SyncEngine
): vscode.Disposable {
    return vscode.commands.registerCommand('auto-continue.forceSync', async () => {
        if (!context.globalState.get('autoContinue.globalTOSAgreed', false)) {
            vscode.window.showErrorMessage('You must agree to the Terms of Service to sync.');
            return;
        }

        await syncEngine.runContinuousSync();

        const stats = syncEngine.getLastSyncStats();
        const sizeMB = (stats.totalBytes / 1024 / 1024).toFixed(1);

        if (stats.fileCount > 0) {
            vscode.window.showInformationMessage(
                `Conversation Sync: ${stats.fileCount} files synced (${sizeMB} MB)`
            );
        } else {
            vscode.window.showInformationMessage('Conversation Sync: Everything is up to date.');
        }
    });
}
