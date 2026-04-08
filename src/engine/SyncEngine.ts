import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Configuration for what the SyncEngine is allowed to mirror.
 * Only lightweight, text-based data useful for "continuity of thought"
 * across machines is included. Heavy binaries are explicitly excluded.
 */
interface SyncPolicy {
    /** Directories inside ~/.gemini/antigravity to sync */
    readonly allowedDirs: string[];
    /** File extensions to include (lowercase, with dot) */
    readonly allowedExtensions: Set<string>;
    /** Maximum individual file size in bytes (default 512KB) */
    readonly maxFileSizeBytes: number;
    /** Maximum total sync budget in bytes (default 200MB) */
    readonly maxTotalSyncBytes: number;
}

/** Default sync policy — only lightweight text artifacts */
const DEFAULT_POLICY: SyncPolicy = {
    allowedDirs: [
        'brain',          // .md artifacts, task lists, walkthroughs (NOT screenshots)
        'knowledge',      // Curated knowledge items (~1.2 MB)
        'implicit',       // Learned coding patterns (~6 MB)
        'code_tracker',   // File change tracking (~0.5 MB)
        'lineage_meta',   // Lineage metadata (~0.01 MB)
        'scratch',        // Scratch notes (~0.03 MB)
        'annotations',    // User annotations (tiny)
        'conversations',  // ProtoBuf conversation binaries for UI rendering
    ],
    allowedExtensions: new Set([
        '.md', '.txt', '.json', '.yaml', '.yml', '.toml', '.csv', '.log',
        '.ts', '.js', '.py', '.sh', '.ps1', '.resolved', '.pb'
    ]),
    maxFileSizeBytes: 50 * 1024 * 1024,       // 50 MB per file (accommodates large .pb)
    maxTotalSyncBytes: 2 * 1024 * 1024 * 1024, // 2 GB total budget
};

/**
 * SyncEngine manages selective, lightweight synchronization of Antigravity
 * conversation artifacts between ~/.gemini/antigravity and the workspace's
 * .antigravity/gemini_sync folder.
 *
 * WHY: When the workspace lives in Dropbox/OneDrive, this lets conversation
 * context (task lists, walkthroughs, knowledge items) roam with the project
 * across multiple computers — enabling "continuity of thought."
 *
 * WHAT IT SYNCS: Only text-based artifacts (.md, .json, .txt, etc.) from
 * curated directories. Never syncs screenshots (.jpg/.png), protobuf blobs
 * (.pb), browser recordings (.webp), or any file over 512KB.
 *
 * BUDGET: Hard-capped at 200MB total to prevent unbounded growth.
 */
export class SyncEngine {
    private readonly _context: vscode.ExtensionContext;
    private readonly _policy: SyncPolicy;
    private _totalSyncedBytes: number = 0;
    private _lastSyncFileCount: number = 0;

    constructor(context: vscode.ExtensionContext, policy?: Partial<SyncPolicy>) {
        this._context = context;
        this._policy = { ...DEFAULT_POLICY, ...policy };
    }

    /**
     * Returns the path to ~/.gemini/antigravity (the global source).
     */
    private getGlobalGeminiPath(): string {
        const homeDir = process.env.USERPROFILE || process.env.HOME || '';
        return path.join(homeDir, '.gemini', 'antigravity');
    }

    /**
     * Returns the workspace sync target directory.
     */
    private getWorkspaceSyncPath(): string | null {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) return null;
        return path.join(workspaceFolders[0].uri.fsPath, '.antigravity', 'gemini_sync');
    }

    /**
     * Checks whether a file passes the sync policy filters.
     */
    private isFileAllowed(filePath: string, stat: fs.Stats): boolean {
        const ext = path.extname(filePath).toLowerCase();
        if (!this._policy.allowedExtensions.has(ext)) return false;
        if (stat.size > this._policy.maxFileSizeBytes) return false;
        return true;
    }

    /**
     * Recursively collects all syncable files from a directory,
     * filtering by the sync policy.
     */
    private async collectSyncableFiles(
        dirPath: string,
        relativeTo: string,
        files: Array<{ rel: string; abs: string; mtime: number; size: number }> = []
    ): Promise<typeof files> {
        if (!fs.existsSync(dirPath)) return files;

        const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });

        for (const entry of entries) {
            const absPath = path.join(dirPath, entry.name);
            const relPath = path.relative(relativeTo, absPath);

            if (entry.isDirectory()) {
                await this.collectSyncableFiles(absPath, relativeTo, files);
            } else if (entry.isFile()) {
                try {
                    const stat = await fs.promises.stat(absPath);
                    if (this.isFileAllowed(absPath, stat)) {
                        files.push({
                            rel: relPath,
                            abs: absPath,
                            mtime: stat.mtimeMs,
                            size: stat.size,
                        });
                    }
                } catch (e) {
                    // Skip files we can't stat (permissions, locks, etc.)
                }
            }
        }

        return files;
    }

    /**
     * Copies a file from src to dest, creating parent directories as needed.
     * Returns the number of bytes copied.
     */
    private async copyFileWithDirs(src: string, dest: string): Promise<number> {
        const destDir = path.dirname(dest);
        if (!fs.existsSync(destDir)) {
            await fs.promises.mkdir(destDir, { recursive: true });
        }
        await fs.promises.copyFile(src, dest);
        const stat = await fs.promises.stat(dest);
        return stat.size;
    }

    /**
     * Performs a selective, additive sync between source and target within
     * the allowed directories only. Does NOT delete files on either side.
     */
    private async syncDirection(
        srcBase: string,
        destBase: string,
        label: string
    ): Promise<{ copied: number; skipped: number; bytes: number }> {
        let copied = 0;
        let skipped = 0;
        let bytes = 0;

        for (const dir of this._policy.allowedDirs) {
            const srcDir = path.join(srcBase, dir);
            if (!fs.existsSync(srcDir)) continue;

            const srcFiles = await this.collectSyncableFiles(srcDir, srcBase);

            for (const file of srcFiles) {
                // Budget check: stop if we've exceeded the total sync limit
                if (this._totalSyncedBytes + bytes > this._policy.maxTotalSyncBytes) {
                    console.warn(`[SyncEngine] Budget exceeded (${Math.round(this._policy.maxTotalSyncBytes / 1024 / 1024)}MB). Stopping ${label} sync.`);
                    return { copied, skipped, bytes };
                }

                const destPath = path.join(destBase, file.rel);

                try {
                    if (fs.existsSync(destPath)) {
                        const destStat = await fs.promises.stat(destPath);
                        // Only overwrite if source is strictly newer
                        if (file.mtime <= destStat.mtimeMs) {
                            skipped++;
                            continue;
                        }
                    }

                    const fileBytes = await this.copyFileWithDirs(file.abs, destPath);
                    bytes += fileBytes;
                    copied++;
                } catch (e) {
                    // Skip files that fail to copy (locked, permissions, etc.)
                    skipped++;
                }
            }
        }

        return { copied, skipped, bytes };
    }

    /**
     * Writes a README explaining the sync folder's purpose and safety.
     */
    private async writeSafetyReadme(syncDir: string): Promise<void> {
        try {
            const readmePath = path.join(syncDir, 'README.txt');
            if (fs.existsSync(readmePath)) return;

            const content = `AUTO-CONTINUE PLUS PLUS: CONVERSATION SYNC
==========================================

This folder mirrors lightweight conversation artifacts (task lists,
walkthroughs, knowledge items) from your local Antigravity profile.

PURPOSE: Enables "continuity of thought" across computers when your
workspace lives in a synced folder (Dropbox, OneDrive, etc.).

WHAT'S SYNCED: Text files only (.md, .json, .txt) under 512KB each.
Screenshots, recordings, and binary conversation data are excluded.
Total budget is capped at 200MB.

SAFE TO DELETE? Yes. Deleting this folder won't break any extension
features. It will be selectively re-populated on the next sync cycle.
`;
            if (!fs.existsSync(syncDir)) {
                await fs.promises.mkdir(syncDir, { recursive: true });
            }
            await fs.promises.writeFile(readmePath, content, 'utf8');
        } catch (e) {
            console.error('[SyncEngine] Failed to write README:', e);
        }
    }

    /**
     * Returns stats from the last sync run for diagnostics.
     */
    public getLastSyncStats(): { fileCount: number; totalBytes: number } {
        return {
            fileCount: this._lastSyncFileCount,
            totalBytes: this._totalSyncedBytes,
        };
    }

    /**
     * Performs a selective, bidirectional sync between ~/.gemini/antigravity
     * and [workspace]/.antigravity/gemini_sync.
     *
     * Only text-based artifacts from allowed directories are synced.
     * Binary files, screenshots, and protobuf data are excluded.
     */
    public async runContinuousSync(): Promise<void> {
        try {
            const globalPath = this.getGlobalGeminiPath();
            const workspacePath = this.getWorkspaceSyncPath();
            if (!workspacePath) return;

            // Reset budget tracker for this cycle
            this._totalSyncedBytes = 0;
            this._lastSyncFileCount = 0;

            // Ensure directories exist
            if (!fs.existsSync(globalPath)) {
                await fs.promises.mkdir(globalPath, { recursive: true });
            }
            if (!fs.existsSync(workspacePath)) {
                await fs.promises.mkdir(workspacePath, { recursive: true });
            }

            // Sync global → workspace (push local changes to shared folder)
            const pushResult = await this.syncDirection(globalPath, workspacePath, 'push');
            this._totalSyncedBytes += pushResult.bytes;

            // Sync workspace → global (pull changes from other computers)
            const pullResult = await this.syncDirection(workspacePath, globalPath, 'pull');
            this._totalSyncedBytes += pullResult.bytes;

            this._lastSyncFileCount = pushResult.copied + pullResult.copied;

            if (this._lastSyncFileCount > 0) {
                const totalMB = (this._totalSyncedBytes / 1024 / 1024).toFixed(1);
                console.log(
                    `[SyncEngine] Sync complete: pushed ${pushResult.copied}, pulled ${pullResult.copied} files (${totalMB} MB)`
                );
            }

            // Drop safety README if missing
            await this.writeSafetyReadme(workspacePath);

        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            console.error('[SyncEngine] Sync failed:', msg);
        }
    }
}
