## 2024-05-18 - Fix timing attack in HandoffProtocol
**Vulnerability:** String comparison used for authorization token validation.
**Learning:** Simple string equality checks leak timing information, allowing attackers to guess the token character by character. Additionally, object allocations (like Buffer) should be inside route conditionals to avoid overhead on unrelated endpoints.
**Prevention:** Use crypto.timingSafeEqual with length checking, and encapsulate auth logic within route constraints.
