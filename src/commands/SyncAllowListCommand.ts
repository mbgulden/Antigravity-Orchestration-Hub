import * as vscode from 'vscode';

export function registerSyncAllowListCommand(context: vscode.ExtensionContext) {
    return vscode.commands.registerCommand('auto-continue.syncAllowListNative', async (payload: string) => {
        try {
            console.log("[Auto-Continue] Settings Sync Triggered Natively.");

            // Basic parsing if payload was stringified by mistake
            let commandList: string[] = [];
            try {
                const parsed = JSON.parse(payload);
                if (Array.isArray(parsed)) {
                    commandList = parsed;
                }
            } catch (e) {
                // Assuming it's newline separated
                commandList = payload
                    .split('\n')
                    .map(c => c.trim())
                    .filter(c => c.length > 0);
            }

            if (commandList.length === 0) {
                console.warn("[Auto-Continue] Sync aborted: allow list payload resulted in 0 commands.");
                return;
            }

            // Sync to Antigravity global configuration
            const targetKeys = [
                'cline.allowedCommands',
                'roo-cline.allowedCommands',
                'antigravity.allowedCommands'
            ];

            let updatedCount = 0;
            // Iterate directly through workspace configuration rather than accessing settings.json via fs for robust OS compat
            for (const key of targetKeys) {
                const sectionRaw = key.split('.')[0];
                const propRaw = key.split('.')[1];
                const config = vscode.workspace.getConfiguration(sectionRaw);
                
                // Get existing array
                const existing = config.get<string[]>(propRaw, []);
                const mergedSet = new Set([...existing, ...commandList]);
                
                // Update Globally
                const finalizedArray = Array.from(mergedSet);
                await config.update(propRaw, finalizedArray, vscode.ConfigurationTarget.Global);
                
                // Securely Cache for Focus Mode Isolation (Toggle Support)
                await context.globalState.update('antigravity.cachedAllowList', finalizedArray);

                updatedCount++;
            }

            vscode.window.showInformationMessage(`Antigravity Hub: Successfully updated Allow List with ${commandList.length} commands across ${updatedCount} extensions.`);

        } catch (error: any) {
            console.error("[Auto-Continue] Sync Settings Error:", error);
            vscode.window.showErrorMessage(`Antigravity Hub: Failed to sync Allow List - ${error.message}`);
        }
    });
}
