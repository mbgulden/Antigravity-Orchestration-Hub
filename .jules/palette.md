## 2024-05-11 - Adding ARIA Labels to Icon-Only Buttons
**Learning:** Found multiple icon-only buttons (`<X />`, `&times;`) without `aria-label` attributes, which creates an accessibility gap for screen readers as they won't know what the button does.
**Action:** When adding close or remove buttons using icons or symbols, always include an `aria-label` (e.g., `aria-label="Close"`) to describe the action.
