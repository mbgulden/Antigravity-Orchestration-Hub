## 2026-05-19 - Hardcoded API Keys in test config
**Vulnerability:** Found hardcoded, plaintext API keys (Google, GitHub, Jules) committed to the repository in `.env.test`.
**Learning:** Hardcoding secrets in `.env` files that are tracked in version control exposes sensitive credentials to anyone with access to the repo, posing a critical security risk.
**Prevention:** Never commit API keys or secrets to Git. `.env` files should be added to `.gitignore`. Example/template `.env` files (like `.env.example` or `.env.test`) must only contain placeholder values.
