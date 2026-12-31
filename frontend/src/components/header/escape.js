// featureos:global-header@1.0.0
import { useEffect, useRef } from 'react';

const stack = [];
document.addEventListener('keydown', (e) => {
  // An open <dialog> handles its own Escape and always sits above panels.
  if (e.key !== 'Escape' || e.defaultPrevented || !stack.length || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  stack.at(-1).current();
});
/** Escape closes only the topmost open thing: whatever opened last. */
export function useEscape(active, onEscape) {
  const latest = useRef(onEscape);
  useEffect(() => { latest.current = onEscape; });
  useEffect(() => {
    if (!active) return undefined;
    stack.push(latest);
    return () => { stack.splice(stack.indexOf(latest), 1); };
  }, [active]);
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]';
/** Keeps Tab inside an element. */
export function cycleTab(e, root) {
  if (e.key !== 'Tab') return;
  const all = [...root.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent && x.tabIndex >= 0);
  const edge = e.shiftKey ? all[0] : all.at(-1);
  if (document.activeElement === edge || !root.contains(document.activeElement) || (e.shiftKey && document.activeElement === root)) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])?.focus(); }
}
