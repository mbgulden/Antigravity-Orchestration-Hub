import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface FileLock {
    filePath: string;
    agentId: string;
    timestamp: number;
}

/**
 * Handles concurrent file access across multiple agents by implementing a Mutex lock system.
 * Locks are stored in a workspace-level file to be shared across isolated agent environments.
 */
export class SwarmLockManager {
    private readonly LOCK_FILE = '.antigravity/swarm_locks.json';
    private _workspaceRoot: string | undefined;
    private _fileWatcher: vscode.FileSystemWatcher | undefined;
    private _cachedLocks: FileLock[] | null = null;
    private _transactionQueue: Promise<any> = Promise.resolve();

    private _onLockChanged = new vscode.EventEmitter<void>();
    public readonly onLockChanged = this._onLockChanged.event;

    constructor() {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders && workspaceFolders.length > 0) {
            this._workspaceRoot = workspaceFolders[0].uri.fsPath;
            // Initialize the lock file asynchronously to avoid blocking the event loop
            this._ensureLockFileExists().catch(console.error);
            this._setupFileWatcher();
        }
    }

    private _setupFileWatcher(): void {
        const lockPath = this._getLockFilePath();
        if (!lockPath) return;

        const pattern = new vscode.RelativePattern(path.dirname(lockPath), path.basename(lockPath));
        this._fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);

        const notifyChange = () => {
            this._cachedLocks = null;
            this._onLockChanged.fire();
        };
        this._fileWatcher.onDidChange(notifyChange);
        this._fileWatcher.onDidCreate(notifyChange);
        this._fileWatcher.onDidDelete(notifyChange);
    }

    private _getLockFilePath(): string | null {
        if (!this._workspaceRoot) return null;
        return path.join(this._workspaceRoot, this.LOCK_FILE);
    }

    private async _ensureLockFileExists(): Promise<void> {
        const lockPath = this._getLockFilePath();
        if (!lockPath) return;

        const dir = path.dirname(lockPath);

        try {
            await fs.promises.mkdir(dir, { recursive: true });
        } catch (e: any) {
            if (e.code !== 'EEXIST') throw e;
        }

        try {
            await fs.promises.stat(lockPath);
        } catch (e: any) {
            if (e.code === 'ENOENT') {
                this._transactionQueue = this._transactionQueue.then(async () => {
                    await fs.promises.writeFile(lockPath, JSON.stringify([], null, 2), 'utf8');
                }).catch(err => {
                    console.error('[SwarmLockManager] Error initializing lock file', err);
                });
                await this._transactionQueue;
            }
        }
    }

    /**
     * Reads all active locks from the shared file.
     */
    private async _readLocks(): Promise<FileLock[]> {
        if (this._cachedLocks !== null) return this._cachedLocks;

        const lockPath = this._getLockFilePath();
        if (!lockPath) return [];

        try {
            await fs.promises.stat(lockPath);
            const content = await fs.promises.readFile(lockPath, 'utf8');
            this._cachedLocks = JSON.parse(content) as FileLock[];
            return this._cachedLocks;
        } catch (e: any) {
            if (e.code !== 'ENOENT') {
                console.error('[SwarmLockManager] Error reading lock file', e);
            }
            return [];
        }
    }

    /**
     * Writes locks to the shared file.
     */
    private async _writeLocksUnsafe(locks: FileLock[]): Promise<void> {
        const lockPath = this._getLockFilePath();
        if (!lockPath) return;

        this._cachedLocks = locks;

        try {
            await fs.promises.writeFile(lockPath, JSON.stringify(locks, null, 2), 'utf8');
            this._onLockChanged.fire();
        } catch (e) {
            console.error('[SwarmLockManager] Error writing lock file', e);
        }
    }

    private _enqueue<T>(operation: () => Promise<T>): Promise<T> {
        const opPromise = this._transactionQueue.then(operation);
        // Ensure queue chain doesn't break on errors, but propagate to caller
        this._transactionQueue = opPromise.catch(() => {});
        return opPromise;
    }

    /**
     * Checks if a file is currently locked by ANY agent.
     */
    public isLocked(filePath: string): Promise<boolean> {
        return this._enqueue(async () => {
            const locks = await this._readLocks();
            // Normalize the path for consistent checks
            const normalizedPath = path.normalize(filePath);
            return locks.some(l => path.normalize(l.filePath) === normalizedPath);
        });
    }

    /**
     * Returns the ID of the agent holding the lock, or null if unlocked.
     */
    public getLockOwner(filePath: string): Promise<string | null> {
        return this._enqueue(async () => {
            const locks = await this._readLocks();
            const normalizedPath = path.normalize(filePath);
            const lock = locks.find(l => path.normalize(l.filePath) === normalizedPath);
            return lock ? lock.agentId : null;
        });
    }

    /**
     * Attempts to acquire a lock on a file for a specific agent.
     * @returns True if successful, false if the file is already locked by another agent.
     */
    public acquireLock(filePath: string, agentId: string): Promise<boolean> {
        return this._enqueue(async () => {
            const locks = await this._readLocks();
            const normalizedPath = path.normalize(filePath);

            const existingLockIndex = locks.findIndex(l => path.normalize(l.filePath) === normalizedPath);

            if (existingLockIndex !== -1) {
                const existingLock = locks[existingLockIndex];
                if (existingLock.agentId === agentId) {
                    // Agent already has the lock, update timestamp
                    existingLock.timestamp = Date.now();
                    await this._writeLocksUnsafe(locks);
                    return true;
                }
                // Another agent has the lock
                vscode.window.showWarningMessage(`[Swarm Collision Prevented] File ${path.basename(filePath)} is currently locked by Agent: ${existingLock.agentId}.`);
                return false;
            }

            // Acquire new lock
            locks.push({
                filePath: normalizedPath,
                agentId: agentId,
                timestamp: Date.now()
            });

            await this._writeLocksUnsafe(locks);
            console.log(`[SwarmLockManager] Lock acquired on ${path.basename(filePath)} by ${agentId}`);
            return true;
        });
    }

    /**
     * Releases a lock held by a specific agent.
     */
    public releaseLock(filePath: string, agentId: string): Promise<void> {
        return this._enqueue(async () => {
            const locks = await this._readLocks();
            const normalizedPath = path.normalize(filePath);

            const updatedLocks = locks.filter(l => !(path.normalize(l.filePath) === normalizedPath && l.agentId === agentId));

            if (locks.length !== updatedLocks.length) {
                await this._writeLocksUnsafe(updatedLocks);
                console.log(`[SwarmLockManager] Lock released on ${path.basename(filePath)} by ${agentId}`);
            }
        });
    }

    /**
     * Releases all locks held by a specific agent. Useful when an agent thread completes or crashes.
     */
    public releaseAllLocksForAgent(agentId: string): Promise<void> {
        return this._enqueue(async () => {
            const locks = await this._readLocks();
            const updatedLocks = locks.filter(l => l.agentId !== agentId);

            if (locks.length !== updatedLocks.length) {
                await this._writeLocksUnsafe(updatedLocks);
                console.log(`[SwarmLockManager] Released all locks for agent ${agentId}`);
            }
        });
    }

    public dispose() {
        this._onLockChanged.dispose();
        if (this._fileWatcher) {
            this._fileWatcher.dispose();
        }
    }
}
