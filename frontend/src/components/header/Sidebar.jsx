// featureos:global-header@1.0.0
// featureos:draggable-sidebar@1.1.1
import { ChevronRight, ChevronUp, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import Brand from '@/components/layout/Brand';
import { Rosette } from '@/components/layout/Ornaments';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useMedia } from '@/lib/hooks';
import { cycleTab, useEscape } from './escape';
import { initials } from './logic';
import { above, arrange, moveItem, moveSection, sectionAbove, visible } from './order';
import { accountPath, roleName } from './Profile';
import SidebarGrip, { useSidebarWidth } from './SidebarGrip';
import './sidebar.css';

/** Sections and items as the product ships them. */
const sectionsOf = (nav, area) => [...new Map(nav.map((n) => [n.section ?? 'main', n.group ?? area]))].map(([id, label]) => ({ id, label, items: nav.filter((n) => (n.section ?? 'main') === id) }));

/** The person's own order. Reading never saves; only a move does. */
function useOrder(catalogue, nav) {
  const { user, savePreference } = useAuth();
  const toast = useToast();
  const [moved, setMoved] = useState(null); // shown at once, also when it could not be saved
  const { groups, fresh } = useMemo(() => arrange(catalogue, moved ?? user.preferences?.sidebarOrder), [catalogue, moved, user.preferences?.sidebarOrder]);
  const view = useMemo(() => visible(catalogue, groups, new Set(nav.map((n) => n.id))), [catalogue, groups, nav]);
  const save = (next) => {
    const order = { v: 2, groups: next };
    setMoved(order);
    savePreference('sidebarOrder', order).catch(() => toast.error('The new menu order could not be saved. It stays until you reload the page, then the previous order comes back.'));
    return visible(catalogue, next, new Set(nav.map((n) => n.id)));
  };
  return { groups, fresh, view, save };
}

const Up = ({ of, name, disabled, onClick }) => <button type="button" data-up={of} aria-label={name} title="Move up" disabled={disabled} onClick={onClick} className="side-up"><ChevronUp aria-hidden /></button>;

/** As wide as the person made it beside the page, a 68px rail when collapsed, and a drawer over the page below 1024px. */
export default function Sidebar({ catalogue: shipped, nav, home, area, rail, open, onClose }) {
  const box = useRef(null);
  const focusOn = useRef(null);
  const { user } = useAuth();
  const toast = useToast();
  const wide = useMedia('(min-width: 1024px)');
  const width = useSidebarWidth();
  const [tip, setTip] = useState(null);
  const [said, setSaid] = useState('');
  const [drag, setDrag] = useState(null); // { item } or { section }
  const [over, setOver] = useState(null); // { g, before, mark, edge }: where it would land and the line that shows it
  const catalogue = useMemo(() => sectionsOf(shipped, area), [shipped, area]);
  const { groups, fresh, view, save } = useOrder(catalogue, nav);
  const icons = rail && wide; // icons only: nothing can be moved there
  useEscape(open, onClose);
  useEffect(() => { if (open) box.current.querySelector('button').focus(); }, [open]);
  useLayoutEffect(() => { // after a move by the arrow, focus stays with what moved
    const { up, link } = focusOn.current ?? {};
    focusOn.current = null;
    const button = up && box.current.querySelector(`[data-up="${up}"]`);
    if (button) (button.disabled ? box.current.querySelector(`[data-item="${link}"] a`) : button).focus();
  }, [groups]);
  const show = (label) => (e) => { if (icons) { const r = e.currentTarget.getBoundingClientRect(); setTip({ label, top: r.top + r.height / 2, left: r.right + 10 }); } };
  const hide = () => setTip(null);

  const place = (next, { item, section }) => {
    if (next === groups) return false; // dropped where it was: nothing to save
    const now = save(next);
    const s = now.find((x) => (item ? x.items.some((n) => n.id === item) : x.id === section));
    if (item) { const at = s.items.findIndex((n) => n.id === item); setSaid(`${s.items[at].label} moved to position ${at + 1} of ${s.items.length} in ${s.label}`); } else setSaid(`${s.label} section moved to position ${now.indexOf(s) + 1} of ${now.length}`);
    return true;
  };
  const itemUp = (id) => {
    const to = above(catalogue, groups, view, id);
    focusOn.current = { up: `item-${id}`, link: id };
    if (!to || !place(moveItem(groups, id, to.g, to.before), { item: id })) focusOn.current = null;
  };
  const sectionUp = (s) => {
    focusOn.current = { up: `section-${s.id}`, link: s.items[0].id };
    if (!place(moveSection(groups, s.id, sectionAbove(view, s.id)), { section: s.id })) focusOn.current = null;
  };

  const start = (what, name) => (e) => {
    if (icons) { e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', name);
    setDrag(what);
  };
  /** Where the dragged thing would land for this place of the pointer; undefined between rows, where the last answer stays. */
  const landing = (e) => {
    const part = e.target.closest('[data-section]');
    if (!part) return undefined;
    const lower = (el) => { const r = el.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
    const at = view.findIndex((s) => s.id === part.dataset.section); const s = view[at];
    if (drag.section) {
      const next = lower(part) ? view[at + 1] : s;
      return next ? { before: next.id, mark: `section-${next.id}`, edge: 'top' } : { before: null, mark: `section-${s.id}`, edge: 'bottom' };
    }
    const row = e.target.closest('[data-item]');
    if (!row) return e.target.closest('.side-head') ? { g: s.id, before: s.items[0].id, mark: `item-${s.items[0].id}`, edge: 'top' } : undefined;
    const i = s.items.findIndex((n) => n.id === row.dataset.item);
    const next = lower(row) ? s.items[i + 1] : s.items[i];
    return next ? { g: s.id, before: next.id, mark: `item-${next.id}`, edge: 'top' } : { g: s.id, before: null, mark: `item-${s.items[i].id}`, edge: 'bottom' };
  };
  const end = () => { setDrag(null); setOver(null); };
  const onList = {
    onDragOver: (e) => { if (!drag) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const to = landing(e); if (to && (to.mark !== over?.mark || to.edge !== over.edge)) setOver(to); },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); },
    onDrop: (e) => { if (!drag) return; e.preventDefault(); const to = landing(e) ?? over; if (to) place(drag.item ? moveItem(groups, drag.item, to.g, to.before) : moveSection(groups, drag.section, to.before), drag); end(); },
    onDragEnd: (e) => { if (drag && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-fixed]')) toast.info('This part of the menu always stays where it is.'); end(); },
  };
  const fixed = { 'data-fixed': true, onDragOver: (e) => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = 'none'; } } };
  const edge = (mark) => (over?.mark === mark ? over.edge : undefined);
  const onlyWide = rail ? 'lg:sr-only' : '';

  return (
    <>
      <div aria-hidden onClick={onClose} className={`fixed inset-0 z-40 bg-[rgb(15_17_19/0.45)] transition-opacity duration-200 lg:hidden ${open ? '' : 'pointer-events-none opacity-0'}`} />
      <aside ref={box} aria-label="Main menu" data-rail={rail || undefined} onKeyDown={(e) => { if (open) cycleTab(e, box.current); }}
        className={`look-side flex shrink-0 flex-col border-r border-line bg-surface max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:w-70 max-lg:max-w-[85vw] max-lg:shadow-pop max-lg:transition-[translate,visibility] max-lg:duration-220 lg:sticky lg:top-0 lg:h-dvh ${width.live ? '' : 'lg:transition-[width] lg:duration-220'} ${open ? '' : 'max-lg:invisible max-lg:-translate-x-full'} ${rail ? 'lg:w-17' : 'lg:w-(--sb-w)'}`}
        style={{ '--sb-w': `${width.now}px`, '--ease': 'cubic-bezier(0.2, 0.8, 0.2, 1)', transitionTimingFunction: 'var(--ease)' }}>
        <div {...fixed} className={`look-side-top flex h-(--header-h) shrink-0 items-center justify-between gap-2 border-b border-line px-4 ${rail ? 'lg:justify-center lg:px-0' : ''}`}><Brand to={home} compact={rail} sub={area} /><span className="flex shrink-0 items-center gap-1"><span className={`side-fixed ${rail ? 'lg:hidden' : ''}`}>Fixed</span><button type="button" aria-label="Close menu" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-text lg:hidden"><X className="size-5" aria-hidden /></button></span></div>
        <div className="look-side-scroll flex-1 overflow-x-hidden overflow-y-auto lg:mr-2" onScroll={hide}><nav aria-label={area} className="p-2.5" {...onList}>
          {view.map((s, at) => (
            <section key={s.id} data-section={s.id} data-drop={edge(`section-${s.id}`)} aria-labelledby={`side-${s.id}`} className={`look-nav-group side-part ${drag?.section === s.id ? 'opacity-40' : ''}`}>
              {/* A heading leads nowhere, so a click says what it is for. */}
              <div className="side-head" draggable title="Drag to move this section" onDragStart={start({ section: s.id }, s.label)} onClick={(e) => { if (!e.target.closest('button')) toast.info(`Drag “${s.label}” to move the whole section, or use its arrow.`); }}>
                <Up of={`section-${s.id}`} name={`Move the ${s.label} section up`} disabled={!at} onClick={() => sectionUp(s)} />
                <span id={`side-${s.id}`} className="look-nav-title min-w-0 flex-1 truncate text-xs font-semibold tracking-wide text-muted uppercase">{s.label}</span>
                <span aria-hidden className="text-xs text-muted tabular-nums">{s.items.length}</span>
              </div>
              <div role="list" aria-label={s.label}>
                {s.items.map(({ id, to, label, icon: Icon }, i) => (
                  <div key={id} role="listitem" data-item={id} data-drop={edge(`item-${id}`)} aria-posinset={i + 1} aria-setsize={s.items.length} draggable={!icons} onDragStart={start({ item: id }, label)} className={`side-row ${drag?.item === id ? 'opacity-35' : ''}`}>
                    <span className={rail ? 'lg:hidden' : ''}><Up of={`item-${id}`} name={`Move ${label} up`} disabled={!above(catalogue, groups, view, id)} onClick={() => itemUp(id)} /></span>
                    <NavLink to={to} draggable={false} onClick={() => { hide(); onClose(); }} onMouseEnter={show(label)} onMouseLeave={hide} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(label)(e); }} onBlur={hide}
                      className={({ isActive }) => `look-nav side-link mb-0.5 flex min-h-(--nav-h) items-center gap-3 rounded-lg px-3 font-semibold focus-visible:-outline-offset-2 ${rail ? 'lg:justify-center lg:px-0' : ''} ${isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-sunken hover:text-text'}`}><Icon className="size-5 shrink-0" aria-hidden /><span className={`truncate ${onlyWide}`}>{label}</span>{fresh.has(id) && <span className={`side-new ${rail ? 'lg:hidden' : ''}`}>New</span>}</NavLink>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </nav><Rosette className="look-side-art" /></div>
        <div {...fixed} className="side-foot border-t border-line">
          <Link to={accountPath(user.role)} draggable={false} onClick={() => { hide(); onClose(); }} onMouseEnter={show('My account')} onMouseLeave={hide} className="side-me">
            <span aria-hidden className="side-avatar">{initials(user.name)}</span>
            <span className={`min-w-0 flex-1 ${onlyWide}`}><b className="block truncate text-sm font-semibold">{user.name}</b><span className="block truncate text-xs text-muted">{roleName(user.role)}<span className="sr-only">, my account</span></span></span>
            <span className={`side-fixed ${rail ? 'lg:hidden' : ''}`}>Fixed</span><ChevronRight className={`size-4 shrink-0 text-muted ${rail ? 'lg:hidden' : ''}`} aria-hidden />
          </Link>
        </div>
        {wide && !rail && <SidebarGrip width={width} />}
        <p role="status" className="sr-only">{said}</p>
        {tip && <span aria-hidden className="pointer-events-none fixed z-50 -translate-y-1/2 rounded-md bg-text px-2 py-1 text-xs font-medium whitespace-nowrap text-bg" style={{ top: tip.top, left: tip.left }}>{tip.label}</span>}
      </aside>
    </>
  );
}
