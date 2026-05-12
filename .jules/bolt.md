## 2024-06-25 - V8 String Concatenation vs Array Buffers
**Learning:** In V8, sequential `+=` string concatenation inside large `forEach` loops (often used to build HTML chunks or prompts) can cause excessive memory allocation and garbage collection jank compared to array buffering (`map().join('')` or `[].push().join('')`).
**Action:** When refactoring rendering logic, replace string accumulations inside loops with `Array.prototype.map().join('')` or buffer arrays to improve performance. Ensure any temporary benchmark scripts used to measure this are deleted before submission.
