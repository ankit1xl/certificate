// featureos:table-standard-format1@1.8.2
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const cx = (...c) => c.filter(Boolean).join(' ');
const GAP = 4; const EDGE = 8;

/**
 * A button with a floating panel. It uses the browser's own popover layer, so a scrolling table or a dialog never clips it,
 * and Escape, outside clicks and focus return work without extra code.
 * trigger(props) draws the button; children(close) draws the panel.
 */
export default function Popover({ trigger, children, label, role = 'dialog', align = 'start', className, onKeyDown }) {
  const id = useId();
  const button = useRef(null);
  const panel = useRef(null);
  const [open, setOpen] = useState(false);
  const close = () => { panel.current?.hidePopover(); button.current?.focus(); };
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const b = button.current?.getBoundingClientRect(); const p = panel.current;
      if (!b || !p) return;
      p.style.maxHeight = '';
      const below = innerHeight - b.bottom - GAP - EDGE; const above = b.top - GAP - EDGE;
      const up = p.offsetHeight > below && above > below;
      p.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
      const left = align === 'end' ? b.right - p.offsetWidth : b.left;
      p.style.left = `${Math.max(EDGE, Math.min(left, innerWidth - p.offsetWidth - EDGE))}px`;
      p.style.top = `${up ? b.top - GAP - p.offsetHeight : b.bottom + GAP}px`;
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(panel.current);
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    return () => { size.disconnect(); removeEventListener('scroll', place, true); removeEventListener('resize', place); };
  }, [open, align]);
  return (
    <>
      {trigger({ ref: button, popoverTarget: id, 'aria-haspopup': role, 'aria-expanded': open })}
      <div ref={panel} id={id} popover="auto" role={open ? role : undefined} aria-label={open ? label : undefined} onKeyDown={(e) => onKeyDown?.(e, close)} onBeforeToggle={(e) => { if (e.target !== panel.current) return; if (e.newState === 'closed' && panel.current.contains(document.activeElement)) button.current?.focus({ preventScroll: true }); setOpen(e.newState === 'open'); }}
        className={cx('ui-popover fixed inset-auto m-0 overflow-y-auto rounded-lg border border-line bg-surface p-0 text-left text-base font-normal whitespace-normal text-text shadow-lg', className)}>
        {open && children(close)}
      </div>
    </>
  );
}

function MenuItems({ items, close }) {
  const ref = useRef(null);
  // The items are drawn just before the panel becomes visible, and something hidden cannot take focus.
  useEffect(() => { const at = requestAnimationFrame(() => (ref.current?.querySelector('[aria-checked=true]') ?? ref.current?.firstElementChild)?.focus()); return () => cancelAnimationFrame(at); }, []);
  return (
    <div ref={ref} role="none" className="p-1">
      {items.map((o) => (
        <button key={o.key} type="button" tabIndex={-1} role={o.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={o.checked} onClick={() => { close(); o.onSelect(); }}
          className={cx('flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left hover:bg-sunken focus:bg-sunken', o.danger && 'text-bad')}>
          {o.checked !== undefined && <Check className={cx('size-4 shrink-0', !o.checked && 'invisible')} aria-hidden />}{o.icon && <o.icon className="size-4 shrink-0" aria-hidden />}{o.label}
        </button>
      ))}
    </div>
  );
}
/** items: [{ key, label, onSelect, icon?, danger?, checked? }]. Arrow keys, Home, End and first letters move between items. */
export function Menu({ items, ...rest }) {
  const keys = (e, close) => {
    const all = [...e.currentTarget.querySelectorAll('[role^=menuitem]')];
    const at = all.indexOf(document.activeElement);
    const go = (i) => { e.preventDefault(); all[(i + all.length) % all.length]?.focus(); };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(all.length - 1);
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey) {
      const next = [...all.slice(at + 1), ...all.slice(0, at + 1)].find((b) => b.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()));
      next?.focus();
    }
  };
  return <Popover role="menu" className="min-w-48 max-w-[calc(100vw-1rem)]" onKeyDown={keys} {...rest}>{(close) => <MenuItems items={items} close={close} />}</Popover>;
}

/** Toolbar button. The label is hidden where the table is narrow, and stays available to screen readers and as a tooltip. */
export function ToolButton({ icon: Icon, label, count, wide, chevron, text, className, ...rest }) {
  return (
    <button type="button" title={label} aria-label={count ? `${label}, ${count} active` : label} {...rest}
      className={cx('ui-btn ui-btn-secondary inline-flex h-[var(--control-h,2.75rem)] min-w-[var(--control-h,2.75rem)] shrink-0 items-center justify-center gap-2 rounded-md border border-field bg-surface px-3 font-semibold whitespace-nowrap hover:bg-sunken disabled:opacity-55', count > 0 && 'border-primary text-primary', className)}>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}<span className={wide ? 'truncate' : 'hidden @4xl:inline'}>{text ?? label}</span>
      {count > 0 && <span aria-hidden className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-sm text-on-primary tabular-nums">{count}</span>}{chevron && <ChevronDown className="size-4 shrink-0" aria-hidden />}
    </button>
  );
}
