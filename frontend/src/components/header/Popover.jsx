// featureos:global-header@1.0.0
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cycleTab, useEscape } from './escape';

/** A panel under a header button. onClose(returnFocus): false when the person clicked somewhere else. Mount it only while open. */
export default function Popover({ id, anchor, label, width, onClose, children, className = '' }) {
  const panel = useRef(null);
  const [place, setPlace] = useState(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useLayoutEffect(() => {
    const put = () => {
      const at = anchor.current?.getBoundingClientRect();
      if (!at) return;
      const screen = document.documentElement.clientWidth;
      const top = at.bottom + 8;
      const maxHeight = Math.max(160, window.innerHeight - top - 8);
      if (screen < 640) { setPlace({ top, left: 8, right: 8, maxHeight }); return; }
      setPlace({ top, width, maxHeight, right: Math.min(Math.max(8, screen - at.right), screen - width - 8) });
    };
    put();
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, { passive: true });
    return () => { window.removeEventListener('resize', put); window.removeEventListener('scroll', put); };
  }, [anchor, width]);

  useEffect(() => {
    const el = panel.current;
    (el.querySelector('[data-autofocus]') ?? el).focus({ preventScroll: true });
    const outside = (e) => { if (!el.contains(e.target) && !anchor.current?.contains(e.target) && !e.target.closest('[data-panel-child]')) close.current(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [anchor]);
  useEscape(true, () => onClose(true));

  return createPortal(
    <div ref={panel} id={id} role="dialog" aria-label={label} tabIndex={-1} style={place ?? { opacity: 0, top: 0, width }} onKeyDown={(e) => { if (!e.defaultPrevented && panel.current.contains(e.target)) cycleTab(e, panel.current); }}
      className={`gh-panel fixed z-50 flex flex-col overflow-y-auto overscroll-contain rounded-[14px] border border-line bg-pop text-text shadow-pop ${className}`}>
      {children}
    </div>, document.body);
}

export const PanelHead = ({ title, text, children }) => (
  <div className="flex items-start justify-between gap-2 px-(--pad-panel) pt-(--pad-panel) pb-(--gap-s)"><div><h2 className="text-base font-bold">{title}</h2><p className="text-sm text-muted" aria-live="polite">{text}</p></div>{children}</div>
);
export const PanelFoot = ({ text, children }) => (
  <div className="mt-auto flex items-center justify-between gap-2 border-t border-line bg-sunken px-(--pad-panel) py-(--gap-s) text-sm text-muted"><span>{text}</span>{children}</div>
);
export const linkClass = 'whitespace-nowrap rounded-md px-1.5 py-1 text-sm font-semibold text-primary hover:bg-primary-soft pointer-coarse:py-2.5';

/** A ring that spreads from a pressed button. */
export function ripple(e) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dot = document.createElement('span');
  dot.className = 'gh-ripple';
  dot.addEventListener('animationend', () => dot.remove());
  e.currentTarget.append(dot);
}
