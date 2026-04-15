import sys

def patch_file():
    with open("src/engine/SwarmLockManager.ts", "r") as f:
        content = f.read()

    # Add comments explaining the optimization
    reload_func = """    /**
     * ⚡ Bolt Optimization:
     * Reads the lock file asynchronously to avoid blocking the Extension Host event loop.
     * This cache is kept fresh via vscode.FileSystemWatcher, making `isLocked` a fast O(1) lookup.
     */
    private _reloadLocksAsync(): void {"""

    content = content.replace(
        "    private _reloadLocksAsync(): void {",
        reload_func
    )

    write_locks = """    /**
     * ⚡ Bolt Optimization:
     * Writes locks to the shared file asynchronously to prevent blocking the VS Code UI
     * when multiple agent workers acquire or release locks simultaneously.
     */
    private _writeLocks(locks: FileLock[]): void {"""

    content = content.replace(
        "    private _writeLocks(locks: FileLock[]): void {",
        write_locks
    )

    with open("src/engine/SwarmLockManager.ts", "w") as f:
        f.write(content)

patch_file()
