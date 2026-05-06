## 2026-04-15 - Hexadecimal Permissions Bug
**Vulnerability:** File creation using Node.js `fs.writeFileSync` had the mode set to a hexadecimal literal `0x777` instead of an octal literal `0o777`.
**Learning:** Hexadecimal `0x777` evaluates to decimal 1911, which translates to octal `0o3567`. This inadvertently creates a file that is world-writable and sets the set-group-ID and sticky bits, leading to a severe security risk. This is a quiet failure where the developer thought they were setting standard broad permissions but created an insecure artifact.
**Prevention:** Always use the `0o` prefix for octal literals when defining Unix file modes in Node.js/TypeScript. Additionally, use the principle of least privilege, such as `0o700` for script files that only the owner needs to execute.
