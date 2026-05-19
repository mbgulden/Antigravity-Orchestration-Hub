## 2025-02-28 - Added missing ARIA label to MindStream Close Button
**Learning:** Found an accessibility gap where a purely text-based (or simple `&times;`) close button lacked an `aria-label`, making it difficult for screen reader users to discern its purpose within the `TacticalDashboard.tsx` and `MegaStream.tsx` floating panels. This pattern is common for simple modals/dialogs.
**Action:** Next time, ensure all close icons/buttons have appropriate `aria-label="Close"` attributes to describe the action for screen readers.
