# Phase 3 Implementation Plan: Harden CDP DOM-Scraping  (Report 5.3)

**Goal**: Make the Agent Panel automation 100% resilient to CSS framework changes, UI overlays, and shadow-dom nesting issues via strict DOM queries and synthetic PointerEvents.

## 1. Current State Assessment
We investigated the modular injection scripts (`ClickUtils.ts`, `DomUtils.ts`, `ClickingEngine.ts`). We discovered that while the foundational structure for `#shadow-root` traversal (`findElementsPiercingShadow`) and Overlay PointerEvents exists, the actual node selectors are too broad and the Ghost Block piercing is not deep enough.

Currently, the engine relies on generic text lookups against `textContent`, `aria-label`, and `title`. It completely ignores SVG icons, `.codicon` elements, and `data-testid` hooks which are structurally much more robust.

## 2. Proposed Architectural Changes

### A. Strict Selectors & SVG Matches (`ClickUtils.ts`)
We will rewrite `ACTION_NODE_SELECTOR` and `INTERACTIVE_NODE_SELECTOR` to target precise VS Code / IDE icon classes and test-ids rather than just `<button>`.
**Additions**:
- `[data-testid*="accept"]`, `[data-testid*="run"]`
- `.codicon-check`, `.codicon-play`
- `svg[class*="icon"], svg[class*="submit"]`

We will also update `getActionText()` to extract `.className` or `[data-testid]` keywords if standard text labels are missing, preventing silent test failures when buttons are icon-only.

### B. Recursive Ghost Block Peeling (`ClickUtils.ts` -> `clickElement`)
Currently, the engine detects a single `topElement` blocking the click and applies `pointerEvents = 'none'`. However, modern transparent overlays often stack (e.g., a modal backdrop *plus* an animation wrapper).
**Enhancement**: We will implement a `while` loop that continuously evaluates `document.elementFromPoint(x, y)` and peels away layers (recording their initial `pointerEvents` state) until the target `el` is correctly positioned at the top of the Z-index stack.

### C. Enhanced Shadow Piercing (`DomUtils.ts`)
We will harden `findElementsPiercingShadow()` to guarantee it traverses across multiple nested webviews/shadow-roots simultaneously without failing hard if an isolated `frame` throws Cross-Origin security exceptions.

---

## 3. Targeted Files for Modification
- `[MODIFY]` `src/engine/inject/modules/ClickUtils.ts`
- `[MODIFY]` `src/engine/inject/modules/DomUtils.ts`

If you approve this plan, I will immediately execute these full file replacements and ensure they pass compilation checks.
