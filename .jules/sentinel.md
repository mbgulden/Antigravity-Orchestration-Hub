## 2025-05-22 - [Timing Attack in HandoffProtocol]
**Vulnerability:** A simple string equality check `authHeader === expectedAuth` was used to validate the `handoffToken` in `HandoffProtocol.ts`.
**Learning:** This exposes a timing vulnerability where attackers can potentially guess the token by observing string comparison execution times.
**Prevention:** Use `crypto.timingSafeEqual` with Buffers constructed from the user input and expected value. Be mindful to check lengths first to avoid length mismatch errors with `timingSafeEqual`.
