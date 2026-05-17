## 2024-05-17 - React TypeScript strict error matching catch blocks
**Learning:** Adding empty catch blocks `catch(e) {}` trigger ESLint errors for unused variables and empty blocks in standard React TypeScript.
**Action:** When adding or retaining catch blocks in frontend React components, ensure empty blocks are either commented `catch { /* ignore */ }` and errors have `e: unknown` if they must be caught.
