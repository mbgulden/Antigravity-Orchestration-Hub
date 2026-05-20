## 2026-05-20 - Prevent Webhook Authentication Timing Attacks
**Vulnerability:** Found an insecure string equality check (`authHeader === expectedAuth`) used to validate the Webhook yield authorization token in `HandoffProtocol.ts`. This creates a timing vulnerability where attackers can potentially guess the token by measuring the time taken for the comparison to fail.
**Learning:** Node's built-in `crypto.timingSafeEqual` is the standard defense but throws an error if lengths mismatch, which itself leaks the length of the expected token.
**Prevention:** To safely use `crypto.timingSafeEqual` without length leakage, hash both the expected and actual tokens with a constant-length digest (like SHA-256) first before performing the comparison.
