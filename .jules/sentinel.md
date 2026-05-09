## 2024-11-20 - RCE vulnerability via Shell Injection
**Vulnerability:** Found insecure wrappers around `child_process.exec` that passed unescaped strings directly to the shell, making the system vulnerable to code injection via inputs like branch names and LLM outputs.
**Learning:** `child_process.exec` runs commands within a shell environment which will process shell metacharacters and can execute multiple commands. The code was using manually crafted string templates which are inherently brittle.
**Prevention:** Strictly use `child_process.execFile` or `child_process.spawn` combined with explicit array configurations for arguments. This prevents the shell from interpreting the payload.
