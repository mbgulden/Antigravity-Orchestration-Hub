## 2024-05-24 - Command Injection Vulnerability in JulesExecutor
**Vulnerability:** Command injection in `_executeShellCommand` via string interpolation of `options.scoutBranch` and `safePrompt` in `JulesExecutor.ts`.
**Learning:** `exec` was used with string concatenation for branch names and user input, allowing arbitrary command execution if these variables contain shell metacharacters.
**Prevention:** Use `child_process.execFile` or `child_process.spawn` with an array of arguments, or strictly sanitize inputs if shell features are truly required.
