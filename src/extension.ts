import * as vscode from 'vscode';
import { StateManager } from './state/StateManager';
import { StatusBar } from './ui/StatusBar';
import { PollingEngine } from './engine/PollingEngine';
import { BanList } from './security/BanList';
import { Watchdog } from './engine/Watchdog';
import { ContextTracker } from './engine/ContextTracker';
import { HandoffProtocol } from './engine/HandoffProtocol';
import { DashboardWebview } from './ui/DashboardWebview';
import { SyncEngine } from './engine/SyncEngine';
import { SystemOptimizer } from './engine/SystemOptimizer';
import { SwarmLockManager } from './engine/SwarmLockManager';
import { ContractManager } from './engine/ContractManager';
import { SwarmOrchestrator } from './engine/SwarmOrchestrator';
import { CDPHandler } from './engine/CDPHandler';
import { SwarmWebview } from './ui/SwarmWebview';
import * as cp from 'child_process';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { BoltOnRegistry } from './boltons/BoltOnRegistry';
import { ZeroTrustValidator } from './security/ZeroTrustValidator';
import { FileReaderWriterBoltOn } from './boltons/impl/FileReaderWriterBoltOn';
import { BudgetManager } from './engine/BudgetManager';
import { UnitTestingBoltOn } from './boltons/impl/UnitTestingBoltOn';
import { ExternalBoltOnAdapter } from './boltons/ExternalBoltOnAdapter';
import { SupervisorDaemonManager } from './engine/SupervisorDaemonManager';
import { PhoenixProtocol } from './engine/PhoenixProtocol';
import { OrchestratorAgent } from './engine/OrchestratorAgent';
import { SessionTracker } from './engine/SessionTracker';

import { checkGlobalTOS } from './utils/tos';
import { registerToggleCommand } from './commands/ToggleCommand';
import { registerSettingsCommand } from './commands/SettingsCommand';
import { registerDashboardCommand } from './commands/DashboardCommand';
import { registerForceSyncCommand } from './commands/ForceSyncCommand';
import { registerSpawnSwarmCommand } from './commands/SpawnSwarmCommand';
import { registerEnableCDPCommand } from './commands/EnableCDPCommand';
import { registerCreateShortcutCommand } from './commands/CreateShortcutCommand';
import { registerRAMFlushCommand } from './commands/RAMFlushCommand';
import { registerSyncAllowListCommand } from './commands/SyncAllowListCommand';
import { registerInterventionCommand } from './commands/InterventionCommand';
import { InterventionManager } from './engine/InterventionManager';

/**
 * Extension entry point.
 * This method is called when the extension is activated.
 */
export function activate(context: vscode.ExtensionContext) {
    console.log('Auto-Continue Plus Plus is now initializing.');

    // Initialize Security and State
    const stateManager = new StateManager(context);
    const banList = new BanList();
    const contextTracker = new ContextTracker(stateManager);
    const syncEngine = new SyncEngine(context);
    const cdpHandler = new CDPHandler();
    cdpHandler.start(context); // Start Native Backdoor unambiguously on boot

    // Event-driven StatusBar badge: flips to green the instant the renderer connects
    cdpHandler.onConnectionChange((connected: boolean) => {
        if (statusBar) {
            statusBar.setCdpStatus(connected, false);
        }
    });

    const budgetManager = BudgetManager.getInstance(stateManager);

    // Session State Machine: Initialize tracker for deterministic stall detection
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
    const sessionTracker = new SessionTracker(workspaceRoot);
    sessionTracker.initialize().catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[Extension] SessionTracker initialization failed: ${message}`);
    });

    // Phoenix Protocol: Self-Update & Resume
    const phoenixProtocol = new PhoenixProtocol(context, cdpHandler);
    phoenixProtocol.startTriggerWatch();

    // Initialize UI Features
    const statusBar = new StatusBar(context, stateManager);
    statusBar.setContextTracker(contextTracker); // Link UI to live tracker

    const lockManager = new SwarmLockManager();
    const contractManager = new ContractManager();
    const handoffProtocol = new HandoffProtocol(stateManager, contextTracker, contractManager, cdpHandler);

    // Initialize Bolt-On Infrastructure
    const zeroTrustValidator = new ZeroTrustValidator();
    const boltOnRegistry = new BoltOnRegistry();

    // Register Default Bolt-Ons
    const fileReaderWriter = new FileReaderWriterBoltOn(contractManager, lockManager);
    boltOnRegistry.register(fileReaderWriter);

    const unitTestingBoltOn = new UnitTestingBoltOn();
    boltOnRegistry.register(unitTestingBoltOn);

    const swarmOrchestrator = new SwarmOrchestrator(handoffProtocol, contractManager, lockManager, boltOnRegistry, budgetManager, sessionTracker, zeroTrustValidator);

    // Recovery Protocol for Stuck Agents
    const handleRecovery = async () => {
        console.warn('[Auto-Continue] Executing Recovery Protocol...');

        try {
            // Attempt to trigger common retry/wake-up commands blindly
            const recoveryCommands = [
                'antigravity.retry',
                'cline.retry',
                'continue.retry'
            ];
            for (const cmd of recoveryCommands) {
                try {
                    await vscode.commands.executeCommand(cmd);
                } catch (e: any) {
                    // Ignore not found silently
                }
            }
        } catch (e) {
            console.error('[Auto-Continue] Recovery error:', e);
        }

        vscode.window.showWarningMessage('Auto-Continue: Agent appeared stuck. Attempting recovery...');
        stateManager.incrementStat('recoveries');
    };

    const watchdog = new Watchdog(stateManager, handleRecovery);
    const orchestratorAgent = new OrchestratorAgent(stateManager, contextTracker, contractManager, cdpHandler, sessionTracker);

    // Helper to attempt running the accepting commands ensuring the webview can process them
    const executeAcceptCommands = async (commandsList: string[]): Promise<boolean> => {
        let executed = false;
        for (const cmd of commandsList) {
            try {
                await vscode.commands.executeCommand(cmd);
                executed = true;
            } catch (e: any) {
                // Silently ignore "command not found" errors as extensions lazily load,
                // but log other potential issues if necessary.
                if (e && e.message && !e.message.includes('not found')) {
                    console.debug(`[Auto-Continue] Command ${cmd} failed:`, e.message);
                }
            }
        }
        return executed;
    };

    // Dynamic File Accept Handler
    const handleFileAccept = async () => {
        // Prevent accepts if we are in the middle of a handoff override
        if (handoffProtocol.isHandingOff) return;

        try {
            const knownCommands = [
                // --- Antigravity ---
                // Native Auto-Accept commands that work even when webview is backgrounded/minified
                'antigravity.agent.acceptAgentStep',
                'antigravity.command.accept',
                'antigravity.prioritized.agentAcceptFocusedHunk',

                // --- Cline ---
                'cline.acceptAll',
                'cline.acceptAllFiles',
                'cline.acceptAllDiffs',
                'cline.acceptDiff',
                'cline.acceptTask',

                // --- Roo Code ---
                'roo-cline.acceptAll',
                'roo-cline.acceptAllFiles',
                'roo-cline.acceptAllDiffs',
                'roo-cline.acceptDiff',
                'roo-cline.acceptTask',

                // --- Continue ---
                'continue.acceptAll',
                'continue.acceptAllDiffs',
                'continue.acceptDiff',

                // --- Cursor ---
                'cursor.acceptAll',
                'cursor.acceptDiff'
            ];

            const accepted = await executeAcceptCommands(knownCommands);

            if (accepted) {
                watchdog.ping(); // Agent is alive!
                contextTracker.markAgentActivity();
                statusBar.update();
                stateManager.incrementStat('files');
            }
        } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
    };

    // Dynamic Terminal Accept Handler
    const handleTerminalAccept = async () => {
        if (handoffProtocol.isHandingOff) return;

        try {
            const knownTerminalCommands = [
                // --- Antigravity ---
                'antigravity.terminalCommand.accept',
                'antigravity.agent.acceptAgentStep',
                'antigravity.command.accept',

                // --- Cline ---
                'cline.confirmCommand',
                'cline.runCommand',
                'cline.runTerminalCommand',
                'cline.acceptCommand',
                'cline.proceed',

                // --- Roo Code ---
                'roo-cline.confirmCommand',
                'roo-cline.runCommand',
                'roo-cline.runTerminalCommand',
                'roo-cline.acceptCommand',
                'roo-cline.proceed',

                // --- Continue ---
                'continue.confirmCommand',
                'continue.acceptTerminalCommand',
                'continue.runTerminalCommand',

                // --- Cursor ---
                'cursor.confirmCommand',
                'cursor.runCommand'
            ];

            const executed = await executeAcceptCommands(knownTerminalCommands);

            if (executed) {
                watchdog.ping(); // Agent is making moves!
                contextTracker.markAgentActivity();
                contextTracker.addEstimatedTokens(100);
                statusBar.update();
                stateManager.incrementStat('commands');
            }

        } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
    };

    // Initialize Core Engine
    const pollingEngine = new PollingEngine(context, stateManager, handleFileAccept, handleTerminalAccept, cdpHandler);
    const systemOptimizer = new SystemOptimizer(contextTracker);
    context.subscriptions.push(systemOptimizer);

    // Initialize and start the Supervisor Daemon Manager
    const daemonManager = new SupervisorDaemonManager(context);
    daemonManager.start();

    // Bind the context health check directly to the polling interval
    pollingEngine.setContextHealthCheck(async () => {
        if (contextTracker.isOverloaded() && contextTracker.isStable() && !handoffProtocol.isHandingOff) {
            if (contextTracker.isAgentDriving()) {
                await handoffProtocol.executeHandoff();
                statusBar.update();
            } else {
                contextTracker.warnHumanOfOverload();
            }
        }
    });

    const toggleCommand = registerToggleCommand(context, stateManager, statusBar, pollingEngine, watchdog);
    const settingsCommand = registerSettingsCommand();
    const dashboardCommand = registerDashboardCommand(stateManager, contextTracker);
    const forceSyncCommand = registerForceSyncCommand(context, syncEngine);
    const spawnSwarmCommand = registerSpawnSwarmCommand(context, swarmOrchestrator, stateManager, boltOnRegistry, budgetManager);
    const enableCDPCommand = registerEnableCDPCommand(context, cdpHandler);
    const createShortcutCommand = registerCreateShortcutCommand();
    const ramFlushCommand = registerRAMFlushCommand(context);
    const syncAllowListCommand = registerSyncAllowListCommand(context);

    // Phase F: Human Intervention Protocol
    const interventionManager = new InterventionManager(sessionTracker, contractManager, budgetManager, workspaceRoot);
    const interventionCommand = registerInterventionCommand(context, interventionManager, sessionTracker);
    
    // Orchestration Hub URL Opener
    const openOrchestrationHubCommand = vscode.commands.registerCommand('auto-continue.openOrchestrationHub', () => {
        vscode.env.openExternal(vscode.Uri.parse(`http://localhost:5174`));
    });

    // Native Supersmooth Patcher — manual command only, NOT auto-invoked on boot
    // to prevent infinite patch-restart loops when Antigravity's integrity checker
    // reverts DOM patches on cold start.
    const verifyNativePatchesCommand = vscode.commands.registerCommand('auto-continue.verifyNativePatches', () => {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) return;
        
        const scriptPath = path.join(workspaceFolders[0].uri.fsPath, '.agents', 'skills', 'native_supersmooth_patcher', 'scripts', 'patch.js');
        if (fs.existsSync(scriptPath)) {
            vscode.window.showInformationMessage("Antigravity: Verifying Native OS-Level patches for seamless auto-run...");
            cp.exec(`node "${scriptPath}"`, (err, stdout, stderr) => {
                if (err) {
                    vscode.window.showErrorMessage(`Native Patcher Failed: ${err.message}`);
                } else {
                    console.log(stdout);
                    if (stdout.includes("applied successfully")) {
                        vscode.window.showInformationMessage("Antigravity: Native patches successfully applied! Please fully RESTART Antigravity to take effect.", "Restart Now").then(selection => {
                            if (selection === "Restart Now") vscode.commands.executeCommand("workbench.action.reloadWindow");
                        });
                    } else if (stdout.includes("already fully patched")) {
                        vscode.window.showInformationMessage("Antigravity: Native patching confirmed Active & Healthy.");
                    }
                }
            });
        } else {
            vscode.window.showWarningMessage(`Native Patcher script not found at ${scriptPath}`);
        }
    });

    context.subscriptions.push(
        toggleCommand,
        settingsCommand,
        dashboardCommand,
        forceSyncCommand,
        spawnSwarmCommand,
        enableCDPCommand,
        createShortcutCommand,
        ramFlushCommand,
        syncAllowListCommand,
        interventionCommand,
        openOrchestrationHubCommand,
        verifyNativePatchesCommand,
        statusBar,
        contextTracker,
        daemonManager,
        { dispose: () => lockManager.dispose() }
    );

    // Provide an Audit Trail / Hard Enforcement for Swarm Locks
    context.subscriptions.push(
        vscode.workspace.onWillSaveTextDocument(e => {
            if (stateManager.isActive && lockManager.isLocked(e.document.uri.fsPath)) {
                const owner = lockManager.getLockOwner(e.document.uri.fsPath);
                // We use showWarningMessage to create an audit trail toast without crashing VS Code
                vscode.window.showWarningMessage(`[Swarm Lock Violation] File ${e.document.fileName} is currently CHECKED OUT by Worker Agent: ${owner}. Concurrent edits may cause data loss!`);
            }
        })
    );

    // Start the process asynchronously so we don't block extension activation
    checkGlobalTOS(context).then(tosAgreed => {
        if (stateManager.isActive && tosAgreed) {
            pollingEngine.start();
            watchdog.start();
            systemOptimizer.start();
            orchestratorAgent.start();

            // Native patches are applied manually via command palette or agent scripts.
            // DO NOT auto-invoke here — Antigravity's integrity checker reverts patches
            // on cold start, causing an infinite patch-restart notification loop.
        }

        // --- Push Secure Config to Supervisor DB on load & changes ---
        const pushSettingsToSupervisor = async () => {
            try {
                const autoContinueConfig = vscode.workspace.getConfiguration('autoContinue');
                const clineConfig = vscode.workspace.getConfiguration('cline');
                
                const rawGemini = autoContinueConfig.get<string>('geminiApiKey', '');
                const rawGithub = autoContinueConfig.get<string>('githubApiKey', '');
                const rawJules = autoContinueConfig.get<string>('julesApiKey', '');
                const rawCline = clineConfig.get<string>('apiKey', '');
                
                const maskKey = (key: string): string => {
                    if (!key || key.length < 8) return 'Not Configured';
                    return key.substring(0, 7) + '•'.repeat(15) + key.substring(key.length - 4);
                };

                // Dual-key mapping: display names for Dashboard read-only view,
                // canonical names for Supervisor Daemon consumption (chat, jules, github).
                const payload = {
                    keys: {
                        'autoContinue.geminiApiKey': maskKey(rawGemini),
                        'autoContinue.githubApiKey': maskKey(rawGithub),
                        'autoContinue.julesApiKey': maskKey(rawJules),
                        'cline.apiKey': maskKey(rawCline),
                        'gemini_api_key': rawGemini,
                        'github_pat': rawGithub,
                        'jules_api_key': rawJules
                    }
                };

                const isDev = context.extensionMode === vscode.ExtensionMode.Development;
                const pythonPort = isDev ? 5002 : 5001;
                
                fetch(`http://127.0.0.1:${pythonPort}/api/config/keys`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                }).catch(() => {}); // ignore supervisor connection drops quietly
            } catch (e) { console.debug('[Sovereign Audit] Silenced Ex:', e); }
        };
        
        pushSettingsToSupervisor();
        context.subscriptions.push(
            vscode.workspace.onDidChangeConfiguration(e => {
                if (
                    e.affectsConfiguration('autoContinue.geminiApiKey') ||
                    e.affectsConfiguration('autoContinue.githubApiKey') ||
                    e.affectsConfiguration('autoContinue.julesApiKey') ||
                    e.affectsConfiguration('cline.apiKey')
                ) {
                    pushSettingsToSupervisor();
                }
            })
        );
        // -------------------------------------------------------------

        // Set up a background timer for Continuous Sync (every 5 minutes)
        if (tosAgreed) {
            // Run an initial sync immediately upon load
            syncEngine.runContinuousSync();

            const SYNC_INTERVAL_MS = 5 * 60 * 1000;
            const syncInterval = setInterval(() => {
                if (stateManager.isActive) {
                    syncEngine.runContinuousSync();
                }
            }, SYNC_INTERVAL_MS);

            context.subscriptions.push({ dispose: () => clearInterval(syncInterval) });
            
            
            // Safety-net poll for CDP status (the event-driven callback handles 99% of cases)
            setInterval(async () => {
                const status = await cdpHandler.checkCDPStatus();
                statusBar.setCdpStatus(status.active, false);
            }, 15_000); // 15 seconds

            // Phoenix Protocol: Check for resume intent after a self-update reload
            phoenixProtocol.checkAndResume().catch(e => {
                console.error('[Phoenix] Resume check failed:', e);
            });
        }
    });

    // Provide the Orchestration API for Spoke extensions
    return Object.freeze({
        registerBoltOn: (boltOn: any) => {
            console.log(`[Antigravity Hub] Received external Spoke registration: ${boltOn.name || boltOn.id}`);
            const adapter = new ExternalBoltOnAdapter(boltOn);
            boltOnRegistry.register(adapter);
            vscode.window.showInformationMessage(`Antigravity Hub: Successfully loaded Spoke '${boltOn.name || boltOn.id}'`);
        }
    });
}

export function deactivate() {
    console.log('Auto-Continue Plus Plus deactivated.');
}
