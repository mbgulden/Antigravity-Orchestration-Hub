---
name: Native Supersmooth Patcher
description: Automatically applies native DOM and AST regex patching to the local IDE to enable uninterrupted auto-continue and terminal execution without relying on CDP polling.
---

# Native Supersmooth Patcher

This skill encapsulates the node application manipulation functionality derived from the "supersmooth" library.
It watches for IDE upgrades and explicitly overwrites `workbench.html` and `workbench.desktop.main.js` files with `.EAGER` execution policies and DOM polling elements, removing the burden from the Antigravity Orchestration Hub's external CDP capabilities.

## Execution
Can be invoked by the main extension `extension.ts` on startup or via command `Antigravity: Verify Native Patches`.
It relies on the `watchAndRepatch` and `applyPatch` functions inside `./src/watcher.js` and `./src/engine.js`.

### Caveats
If the patch detects a major update, the `checksum.js` module adjusts `product.json` to prevent Corrupt Installation errors.
