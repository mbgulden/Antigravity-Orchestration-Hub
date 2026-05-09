## 2024-05-09 - Insecure File Permissions via Hexadecimal Modes
**Vulnerability:** File creation using `fs.writeFileSync` in `src/commands/EnableCDPCommand.ts` was setting file modes using the hexadecimal literal `0x777` instead of the octal literal `0o700`.
**Learning:** In Node.js (and JavaScript generally), hexadecimal `0x777` evaluates to decimal 1911, which translates to octal `0o3567`. This inadvertently sets world-writable and setgid permissions, creating a severe local privilege escalation vulnerability. The intention was to use octal Unix permissions.
**Prevention:** Always use the octal prefix `0o` (e.g., `0o700`, `0o644`) when setting file modes or permissions. Using `0x` creates completely unintended and insecure access rules.
