## 2026-04-15 - Hexadecimal Permissions Bug
**Vulnerability:** File creation using Node.js `fs.writeFileSync` had the mode set to a hexadecimal literal `0x777` instead of an octal literal `0o777`.
**Learning:** Hexadecimal `0x777` evaluates to decimal 1911, which translates to octal `0o3567`. This inadvertently creates a file that is world-writable and sets the set-group-ID and sticky bits, leading to a severe security risk. This is a quiet failure where the developer thought they were setting standard broad permissions but created an insecure artifact.
**Prevention:** Always use the `0o` prefix for octal literals when defining Unix file modes in Node.js/TypeScript. Additionally, use the principle of least privilege, such as `0o700` for script files that only the owner needs to execute.

## 2025-05-07 - [Command Injection in JulesExecutor]
**Vulnerability:** Found a command injection vulnerability in `src/engine/JulesExecutor.ts` where user-controlled input (`promptPayload`) was unsafely sanitized using basic string replacements and interpolated directly into an `exec()` command string (`jules remote new --repo . --session "${safePrompt}"`).
**Learning:** Basic string replacement for quotes and newlines is insufficient to prevent command injection in a shell environment, as an attacker can still use `$()`, backticks, or other shell-specific injection vectors.
**Prevention:** Always use `child_process.execFile` or `spawn` without shell execution (`shell: false`) and pass arguments securely as an array, completely bypassing shell evaluation.
