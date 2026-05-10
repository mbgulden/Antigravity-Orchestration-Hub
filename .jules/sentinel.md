## 2026-05-10 - Fix Command Injection in exec calls
**Vulnerability:** child_process.exec was used with string interpolation for executing shell commands, allowing potential command injection via shell metacharacters like `$()` or backticks even after basic string replacement scrubbing.
**Learning:** String scrubbing (e.g. replacing quotes and newlines) is an insufficient defense against shell metacharacters.
**Prevention:** Always use child_process.execFile or child_process.spawn with an array of arguments and shell: false to directly execute binaries, bypassing shell interpolation entirely.
