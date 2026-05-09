
## 2025-05-07 - [Command Injection in JulesExecutor]
**Vulnerability:** Found a command injection vulnerability in `src/engine/JulesExecutor.ts` where user-controlled input (`promptPayload`) was unsafely sanitized using basic string replacements and interpolated directly into an `exec()` command string (`jules remote new --repo . --session "${safePrompt}"`).
**Learning:** Basic string replacement for quotes and newlines is insufficient to prevent command injection in a shell environment, as an attacker can still use `$()`, backticks, or other shell-specific injection vectors.
**Prevention:** Always use `child_process.execFile` or `spawn` without shell execution (`shell: false`) and pass arguments securely as an array, completely bypassing shell evaluation.
