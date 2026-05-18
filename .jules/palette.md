## 2025-05-18 - Missing ARIA Labels on Icon-only Buttons
**Learning:** Found multiple icon-only buttons across components (`<X />`, `&times;`, `<Paperclip />`) in the commander-dashboard lacking `aria-label`s, breaking screen reader accessibility.
**Action:** Adding semantic `aria-label` attributes to these icon-only buttons to conform to UX accessibility standards.
