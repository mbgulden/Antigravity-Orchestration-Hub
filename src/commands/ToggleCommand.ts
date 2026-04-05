import * as vscode from 'vscode';
import { StateManager } from '../state/StateManager';
import { StatusBar } from '../ui/StatusBar';
import { PollingEngine } from '../engine/PollingEngine';
import { Watchdog } from '../engine/Watchdog';
import { checkGlobalTOS } from '../utils/tos';

export function registerToggleCommand(
    context: vscode.ExtensionContext,
    stateManager: StateManager,
    statusBar: StatusBar,
    pollingEngine: PollingEngine,
    watchdog: Watchdog
): vscode.Disposable {
    return vscode.commands.registerCommand('auto-continue.toggle', async () => {
        const agreed = await checkGlobalTOS(context);
        if (!agreed) return;

        stateManager.toggleActive();
        statusBar.update();

        // 1. Target namespaces for the allow list isolation feature
        const targetKeys = [
            'cline.allowedCommands',
            'roo-cline.allowedCommands',
            'antigravity.allowedCommands'
        ];

        if (stateManager.isActive) {
            pollingEngine.start();
            watchdog.start();
            
            // Focus Mode Deactivated -> Restore the Allow List
            const cachedList = context.globalState.get<string[]>('antigravity.cachedAllowList', []);
            if (cachedList && cachedList.length > 0) {
                for (const key of targetKeys) {
                    const sectionRaw = key.split('.')[0];
                    const propRaw = key.split('.')[1];
                    const config = vscode.workspace.getConfiguration(sectionRaw);
                    await config.update(propRaw, cachedList, vscode.ConfigurationTarget.Global);
                }
                vscode.window.showInformationMessage(`Antigravity Hub: Restored ${cachedList.length} trusted terminal commands.`);
            }

        } else {
            pollingEngine.stop();
            watchdog.stop();
            
            // Focus Mode Activated -> Isolate the execution engine by wiping the allow list
            for (const key of targetKeys) {
                const sectionRaw = key.split('.')[0];
                const propRaw = key.split('.')[1];
                const config = vscode.workspace.getConfiguration(sectionRaw);
                // Blank the array to block arbitrary terminal executions
                await config.update(propRaw, [], vscode.ConfigurationTarget.Global);
            }
            vscode.window.showInformationMessage('Antigravity Hub: Focus Mode Engaged (Terminal execution isolated).');
        }
    });
}
