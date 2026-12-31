/* featureos:scheduled-reports-module@1.0.8 */
import { Info } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

const GAP = 6;
/**
 * A note that opens on hover, keyboard focus and tap, above everything and inside the screen.
 * lines: a string, or [[label, text]]. Wrap children to make them the trigger; otherwise an info button is drawn.
 */
export default function Explain({ about, lines, children, className = '' }) {
  const trigger = useRef(null);
  const panel = useRef(null);
  const pinned = useRef(false);
  const timer = useRef(0);
  const id = useId();
  useEffect(() => () => clearTimeout(timer.current), []);
  const rows = typeof lines === 'string' ? [[null, lines]] : (lines ?? []).filter(([, text]) => text);
  if (!rows.length) return children ?? null;

  const open = () => {
    clearTimeout(timer.current);
    const p = panel.current;
    if (!p.matches(':popover-open')) p.showPopover();
    const a = trigger.current.getBoundingClientRect();
    const b = p.getBoundingClientRect();
    const below = a.bottom + GAP + b.height <= innerHeight || a.top < b.height + GAP;
    p.style.left = `${Math.max(8, Math.min(a.left, innerWidth - b.width - 8))}px`;
    p.style.top = `${Math.max(8, below ? Math.min(a.bottom + GAP, innerHeight - b.height - 8) : a.top - b.height - GAP)}px`;
  };
  const close = () => { pinned.current = false; clearTimeout(timer.current); if (panel.current?.matches(':popover-open')) panel.current.hidePopover(); };
  const later = () => { timer.current = setTimeout(() => { if (!pinned.current) close(); }, 150); };
  return (
    <>
      <button type="button" ref={trigger} aria-label={children ? undefined : `About ${about}`} aria-describedby={id}
        className={children ? `cursor-help rounded text-inherit decoration-dotted underline-offset-4 [font:inherit] [letter-spacing:inherit] hover:underline ${className}` : `-my-2 inline-grid size-9 shrink-0 place-items-center rounded-full align-middle text-muted hover:bg-sunken hover:text-text pointer-coarse:size-11 ${className}`}
        onMouseEnter={open} onMouseLeave={later} onFocus={open} onBlur={close} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (pinned.current) close(); else { open(); pinned.current = true; } }}>
        {children ?? <Info className="size-4" aria-hidden />}
      </button>
      <span ref={panel} id={id} role="tooltip" popover="manual" onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={later}
        className="ui-popover fixed inset-auto m-0 max-h-[70dvh] w-max max-w-[min(24rem,calc(100vw-40px))] overflow-y-auto rounded-lg border border-line bg-surface p-3 text-left text-sm font-normal whitespace-normal text-text normal-case shadow-lg">
        {rows.map(([label, text], i) => <span key={i} className="block not-first:mt-2">{label && <span className="block font-semibold">{label}</span>}{text}</span>)}
      </span>
    </>
  );
}
