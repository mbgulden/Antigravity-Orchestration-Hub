## 2024-05-24 - Accessibility standards in commander-dashboard
**Learning:** Found multiple instances of icon-only or symbol-only buttons (`<X />`, `&times;`, `<Paperclip />`) in the React components without accessibility labels.
**Action:** When adding close, attach, or remove buttons using icons or symbols, always ensure an `aria-label` attribute is added to provide a descriptive action for screen readers.
