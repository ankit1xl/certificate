// featureos:global-header@1.0.0
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import Brand from '@/components/layout/Brand';
import { Rosette } from '@/components/layout/Ornaments';
import { cycleTab, useEscape } from './escape';

/** 248px beside the page, a 68px rail when collapsed, and a drawer over the page below 1024px. */
export default function Sidebar({ nav, home, area, rail, open, onClose }) {
  const box = useRef(null);
  const [tip, setTip] = useState(null);
  useEscape(open, onClose);
  useEffect(() => { if (open) box.current.querySelector('button').focus(); }, [open]);
  const show = (label) => (e) => { if (rail && matchMedia('(min-width: 1024px)').matches) { const r = e.currentTarget.getBoundingClientRect(); setTip({ label, top: r.top + r.height / 2, left: r.right + 10 }); } };
  const hide = () => setTip(null);
  const groups = [...new Set(nav.map((n) => n.group ?? area))].map((name) => [name, nav.filter((n) => (n.group ?? area) === name)]);
  const text = `truncate ${rail ? 'lg:sr-only' : ''}`;
  return (
    <>
      <div aria-hidden onClick={onClose} className={`fixed inset-0 z-40 bg-[rgb(15_17_19/0.45)] transition-opacity duration-200 lg:hidden ${open ? '' : 'pointer-events-none opacity-0'}`} />
      <aside ref={box} aria-label="Main menu" data-rail={rail || undefined} onKeyDown={(e) => { if (open) cycleTab(e, box.current); }}
        className={`look-side flex shrink-0 flex-col border-r border-line bg-surface max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:w-70 max-lg:max-w-[85vw] max-lg:shadow-pop max-lg:transition-[translate,visibility] max-lg:duration-220 lg:sticky lg:top-0 lg:h-dvh lg:transition-[width] lg:duration-220 ${open ? '' : 'max-lg:invisible max-lg:-translate-x-full'} ${rail ? 'lg:w-17' : 'lg:w-62'}`}
        style={{ '--ease': 'cubic-bezier(0.2, 0.8, 0.2, 1)', transitionTimingFunction: 'var(--ease)' }}>
        <div className={`look-side-top flex h-(--header-h) shrink-0 items-center justify-between gap-2 border-b border-line px-4 ${rail ? 'lg:justify-center lg:px-0' : ''}`}><Brand to={home} compact={rail} sub={area} /><button type="button" aria-label="Close menu" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-text lg:hidden"><X className="size-5" aria-hidden /></button></div>
        <div className="look-side-scroll flex-1 overflow-x-hidden overflow-y-auto" onScroll={hide}><nav aria-label={area} className="p-2.5">
          {groups.map(([name, items]) => <div key={name} className="look-nav-group">
          <p className={`look-nav-title px-3 pt-2 pb-1.5 text-xs font-semibold tracking-wide text-muted uppercase ${rail ? 'lg:sr-only' : ''}`}>{name}</p>
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => { hide(); onClose(); }} onMouseEnter={show(label)} onMouseLeave={hide} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(label)(e); }} onBlur={hide}
              className={({ isActive }) => `look-nav mb-0.5 flex min-h-(--nav-h) items-center gap-3 rounded-lg px-3 font-semibold focus-visible:-outline-offset-2 ${rail ? 'lg:justify-center lg:px-0' : ''} ${isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-sunken hover:text-text'}`}><Icon className="size-5 shrink-0" aria-hidden /><span className={text}>{label}</span></NavLink>
          ))}</div>)}
        </nav><Rosette className="look-side-art" /></div>
        {tip && <span aria-hidden className="pointer-events-none fixed z-50 -translate-y-1/2 rounded-md bg-text px-2 py-1 text-xs font-medium whitespace-nowrap text-bg" style={{ top: tip.top, left: tip.left }}>{tip.label}</span>}
      </aside>
    </>
  );
}
