## 2024-05-21 - Use timingSafeEqual for authentication tokens
**Vulnerability:** A timing attack vulnerability exists in `HandoffProtocol.ts` when validating webhook payloads by using a standard `===` string comparison against an authentication header (`authHeader === expectedAuth`).
**Learning:** String comparisons like `===` fail early if a character doesn't match, allowing an attacker to determine the expected token one character at a time by analyzing the response timing.
**Prevention:** Use `crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))` for secure comparison of tokens or hashes. Ensure that lengths are checked first, as `timingSafeEqual` will throw an error if buffers have different lengths.
