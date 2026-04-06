---
name: Auto-Packager
description: Automatically increments application version and generates a packaged .vsix file via 'npm run package' upon completion of walkthrough.md. 
---

# Auto-Packager Skill

This skill enforces a continuous-deployment cycle for the Antigravity Orchestration Hub by linking task documentation with the build system.

## Trigger Condition
Whenever you (the AI Agent) successfully complete an Execution Phase and finalize the corresponding `walkthrough.md` summarizing the changes, you MUST activate this skill.

## Execution Steps
1. **Increment Version:** Run the command `npm run version:patch` in the root workspace directory to bump the `package.json` version automatically.
2. **Package Application:** Run the command `npm run package`.
3. **Wait for Completion:** Wait for the `vsce package` command to successfully output the new `.vsix` archive file to the root workspace.
4. **Commit & Push to GitHub:** Stage the newly generated `.vsix` file and the updated `package.json` (and any other relevant changes). Commit the changes and push the commit to the `master` branch on GitHub.
5. **Notify User:** Inform the user in your response that the newest `.vsix` file has been packaged, pushed to GitHub master, and is ready for installation.

## Important Note
Do not trigger `npm run deploy` unless explicitly told to do so, as it attempts to publish to the global marketplace. Use `npm run package` for safe local `.vsix` generation.
