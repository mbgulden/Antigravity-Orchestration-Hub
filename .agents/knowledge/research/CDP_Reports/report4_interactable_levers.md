# Deep Dive 3: The Dom "Levers" (Structural Selectors)

This report logs the actual internal selectors—the "levers"—used by the native injection script to coerce sandboxed agents into autonomously accepting code and initiating processes. 

These are the most critical components of the system because they bridge the gap between "dumb clicks" and "intelligent context."

## Lever 1: The Safe `New Chat` Initializer
Found in `CDPHandler.ts`. Rather than clicking a fixed screen coordinate (which breaks on resize), Antigravity traverses the DOM searching for localized accessibility tags indicating reset functionality:

```javascript
const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
const newChatBtn = buttons.find(b => {
    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
    const txt = (b.textContent || '').toLowerCase();
    return aria.includes('new chat') || txt.includes('new chat');
});
newChatBtn.click();
```

## Lever 2: The "Force Input" Payload
React's virtual DOM creates a formidable barrier to external scripting because assigning `textarea.value = "prompt"` does NOT update React's internal state—it just changes the HTML momentarily until React overwrites it. 

The Antigravity lever explicitly binds to the `window.HTMLTextAreaElement` prototype to invoke the native Javascript setter, triggering the underlying framework state:

```javascript
// The Master Input Lever
const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
   window.HTMLTextAreaElement.prototype, "value"
).set;
nativeInputValueSetter.call(textarea, promptPayload);
textarea.dispatchEvent(new Event('input', { bubbles: true }));
```

## Lever 3: The Resilient Pointer Clicker
Modern webviews often layer invisible `div` items (loading screens, scroll blockers, hover tooltips) over buttons. Standard `btn.click()` calls often fail. Antigravity uses a deeply simulated multi-event sequence that physically zeroes in on coordinates and briefly strips CSS pointer barriers.

```javascript
const rect = button.getBoundingClientRect();
const cx = rect.left + rect.width / 2;
const cy = rect.top + rect.height / 2;
const topElement = document.elementFromPoint(cx, cy);

// Strip overlay barriers dynamically
if (topElement && topElement !== button && !button.contains(topElement)) {
    topElement.style.pointerEvents = 'none';
}

// Fire all layers of the DOM event chain
button.dispatchEvent(new PointerEvent('pointerdown', opts));
button.dispatchEvent(new MouseEvent('mousedown', opts));
button.dispatchEvent(new PointerEvent('pointerup', opts));
button.click();

// Also fire standard fallback
button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
```

## Lever 4: Autonomous Hunk Acceptance (DOM Polling)
In `modules/ClickingEngine.ts` (bundled into the payload), the injection payload loops every `800ms` identifying raw confirmation blocks. By identifying specific CSS classes like `cline-accept`, `continue-confirm`, and evaluating if they are rendered in the visible viewport, it accepts code without human interaction automatically.

**These 4 levers represent the sum total control authority required to turn a manual Antigravity.exe environment into a fully automated sovereign workflow.**
