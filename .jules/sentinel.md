## 2025-02-14 - Fix Command Injection in JulesExecutor
**Vulnerability:** Command injection vulnerability in `JulesExecutor.ts` using `child_process.exec`.
**Learning:** External variables (`contract.threadId`, `options.scoutBranch`, `safePrompt`) were concatenated directly into shell commands via string interpolation.
**Prevention:** Use `child_process.execFile` with an array of arguments and `{ shell: false }` to strictly separate the command binary from its arguments.
