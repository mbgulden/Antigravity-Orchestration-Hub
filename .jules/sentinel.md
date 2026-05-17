## 2026-05-17 - Command Injection Vulnerabilities with exec()
**Vulnerability:** Use of `child_process.exec` with unescaped string interpolation for shell commands.
**Learning:** This exposes the application to command injection if any of the interpolated variables can be influenced by user input or workspace paths.
**Prevention:** Strictly use `child_process.execFile` or `child_process.spawn` with an array of arguments, and `shell: false`.
