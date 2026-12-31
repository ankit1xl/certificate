// featureos:global-header@1.0.0
import { ArrowRight, CircleAlert, Clock, LogOut, Moon, PanelLeft, Search, Sun, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import Dialog from './Dialog';
import { mergeGroups, score } from './logic';
import Mark from './Mark';
import { moduleIcon, moduleLabel } from './modules';
import { linkClass } from './Popover';
import { recentSearches } from './storage';

const chip = 'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-sunken px-3 text-sm text-muted hover:border-primary-line hover:text-text pointer-coarse:min-h-10';
const resultsUrl = (q) => `/search?q=${encodeURIComponent(q)}`;

/** Server results for the typed text, 150 ms after typing stops. The last results stay while new ones load. */
function useResults(q, module) {
  const [state, setState] = useState({ key: '', groups: [], total: 0, error: null });
  const [attempt, setAttempt] = useState(0);
  const local = module === 'pages' || module === 'actions';
  const key = q && !local ? JSON.stringify([q, module]) : '';
  useEffect(() => {
    if (!key) return undefined;
    const stop = new AbortController();
    const [text, scope] = JSON.parse(key);
    const timer = setTimeout(() => {
      api.get('/search/palette', { q: text, module: scope }, { signal: stop.signal })
        .then((r) => setState({ key, groups: r.data.groups, total: r.data.total, error: null }))
        .catch((error) => { if (!stop.signal.aborted) setState((s) => ({ ...s, key, error })); });
    }, 150);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [key, attempt]);
  return key ? { ...state, settled: state.key === key, retry: () => setAttempt((n) => n + 1) } : { groups: [], total: 0, error: null, settled: true };
}

export default function Palette({ pages, onClose, onSignOut, onToggleSidebar }) {
  const navigate = useNavigate();
  const { display, setDisplay } = useSite();
  const modules = useApi('/search/modules');
  const input = useRef(null);
  const [text, setText] = useState('');
  const [scope, setScope] = useState('');
  const [picked, setPicked] = useState(0);
  const [recent, setRecent] = useState(recentSearches.read);
  const q = text.trim();
  const { groups, total, error, settled, retry } = useResults(q, scope);

  const local = useMemo(() => {
    const page = (p) => ({ module: 'pages', title: p.label, sub: p.area, icon: p.icon, href: p.to });
    const act = (title, sub, icon, run) => ({ module: 'actions', title, sub, icon, run });
    const themes = [act('Switch to dark theme', 'Display', Moon, () => setDisplay({ theme: 'dark' })), act('Switch to light theme', 'Display', Sun, () => setDisplay({ theme: 'light' }))];
    return {
      pages: pages.map(page),
      actions: [...(display.theme === 'dark' ? themes.reverse() : themes), act('Collapse or expand the sidebar', 'Display', PanelLeft, onToggleSidebar), act('Sign out', 'Your account', LogOut, onSignOut)],
    };
  }, [pages, display.theme, setDisplay, onToggleSidebar, onSignOut]);

  const shown = useMemo(() => {
    const own = ['pages', 'actions'].filter((m) => !scope || scope === m);
    if (!q) return scope ? own.map((m) => ({ module: m, label: moduleLabel(m), items: local[m] })) : [{ module: 'pages', label: 'Go to', items: local.pages.slice(0, 4) }, { module: 'actions', label: 'Quick actions', items: [local.actions[0], ...local.actions.slice(2)] }];
    const matches = own.map((m) => ({ module: m, items: local[m].filter((i) => score(q, i)) }));
    // While newer results load, the old ones stay only where they still match.
    const found = settled && !error ? groups : groups.filter((g) => !scope || g.module === scope).map((g) => ({ ...g, items: g.items.filter((i) => score(q, i)) }));
    return mergeGroups(q, [...found, ...matches]).map((g) => ({ ...g, label: modules.data?.find((m) => m.module === g.module)?.label ?? moduleLabel(g.module) }));
  }, [q, scope, local, groups, settled, error, modules.data]);
  const rows = shown.flatMap((g) => g.items);
  const at = Math.min(picked, rows.length - 1);
  useEffect(() => { document.getElementById(`palette-row-${at}`)?.scrollIntoView({ block: 'nearest' }); }, [at, shown]);

  const change = (value) => { setText(value); setPicked(0); };
  const narrow = (m) => { setScope(m); setPicked(0); input.current.focus(); };
  const leave = (after) => { if (q) recentSearches.add(q); onClose(); after(); };
  const open = (row) => leave(row.run ?? (() => navigate(row.href)));
  const seeAll = () => leave(() => navigate(resultsUrl(q)));
  const escape = () => { if (!text && scope) narrow(''); else onClose(); };
  const keys = (e) => {
    if (e.nativeEvent.isComposing) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) { e.preventDefault(); setPicked((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length); }
    if (e.key === 'Enter') { e.preventDefault(); if (rows[at]) open(rows[at]); else if (q) seeAll(); }
    if (e.key === 'Backspace' && !text && scope) narrow('');
  };
  let n = -1;
  const nothing = q && !rows.length && settled && !error;
  return (
    <Dialog id="palette" aria-label="Search everything" onClose={onClose} onEscape={escape} className="gh-palette">
      <div className="flex max-h-full flex-col max-[620px]:h-full">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search className="size-[18px] shrink-0 text-muted" aria-hidden />
          <input ref={input} autoFocus type="search" value={text} onChange={(e) => change(e.target.value)} onKeyDown={keys} maxLength={200} placeholder="Search pages, people, certificates…" autoComplete="off" spellCheck={false} enterKeyHint="search"
            role="combobox" aria-label="Search everything" aria-expanded={rows.length > 0} aria-controls="palette-rows" aria-autocomplete="list" aria-activedescendant={rows.length ? `palette-row-${at}` : undefined}
            className="h-[54px] min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
          {scope && <span className="flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary-soft pr-1 pl-2.5 text-sm font-semibold whitespace-nowrap text-primary">{moduleLabel(scope)} only<button type="button" aria-label="Search everything again" onClick={() => narrow('')} className="grid size-5 place-items-center rounded-full hover:bg-surface pointer-coarse:size-7"><X className="size-3" aria-hidden /></button></span>}
          <button type="button" aria-label="Close search" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-muted hover:bg-sunken hover:text-text pointer-coarse:size-10"><X className="size-4" aria-hidden /></button>
        </div>
        <div className={`max-h-[min(420px,60vh)] min-h-0 flex-1 p-1.5 max-[620px]:max-h-none ${q || scope ? 'flex flex-col' : 'overflow-y-auto'}`}>
          {!q && !scope && <>
            {recent.length > 0 && <section aria-label="Recent searches"><p className="flex items-center justify-between px-2.5 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">Recent searches<button type="button" className={`${linkClass} tracking-normal normal-case`} onClick={() => { recentSearches.clear(); setRecent([]); input.current.focus(); }}>Clear</button></p>
              <div className="flex flex-wrap gap-1.5 px-2.5 pt-1 pb-2">{recent.map((r) => <button key={r} type="button" className={chip} onClick={() => { change(r); input.current.focus(); }}><Clock className="size-3.5 shrink-0" aria-hidden /><span className="max-w-48 truncate">{r}</span></button>)}</div></section>}
            <section aria-label="Jump to"><p className="px-2.5 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">Jump to</p>
              <div className="flex flex-wrap gap-1.5 px-2.5 pt-1 pb-2">{['pages', ...(modules.data ?? []).map((m) => m.module), 'actions'].map((m) => <button key={m} type="button" className={chip} onClick={() => narrow(m)}>{modules.data?.find((x) => x.module === m)?.label ?? moduleLabel(m)}</button>)}</div></section>
          </>}
          {!q && scope && !rows.length && <p className="px-3 py-7 text-center text-sm text-muted">Type to search {moduleLabel(scope).toLowerCase()}.</p>}
          {error && q && <div role="alert" className="flex flex-wrap items-center gap-x-2 px-3 py-3 text-sm text-muted"><CircleAlert className="size-4 shrink-0 text-bad" aria-hidden />{error.status === 429 ? 'Too many searches. Try again in a few seconds.' : 'Search is unavailable.'}<button type="button" className={linkClass} onClick={retry}>Try again</button></div>}
          <div id="palette-rows" role="listbox" aria-label="Search results" hidden={!rows.length} className={q || scope ? 'min-h-0 overflow-y-auto' : undefined}>
            {shown.map((g) => g.items.length > 0 && (
              <div key={g.module} role="group" aria-labelledby={`palette-${g.module}`}>
                <p id={`palette-${g.module}`} role="presentation" className="flex justify-between px-2.5 pt-2.5 pb-1 text-xs font-semibold tracking-wide text-muted uppercase"><span>{g.label}</span>{g.total > g.items.length && <span className="font-medium tracking-normal normal-case">{g.items.length} of {g.total}</span>}</p>
                {g.items.map((row) => {
                  n += 1;
                  const index = n;
                  const on = index === at;
                  const Icon = row.icon ?? moduleIcon(row.module);
                  return (
                    <div key={row.href ?? row.title} id={`palette-row-${index}`} role="option" aria-selected={on} onPointerMove={() => { if (!on) setPicked(index); }} onClick={() => open(row)} className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 ${on ? 'bg-primary-soft' : ''}`}>
                      <span className={`grid size-[30px] shrink-0 place-items-center rounded-lg ${on ? 'bg-primary text-on-primary' : 'bg-sunken text-muted'}`}><Icon className="size-4" aria-hidden /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium"><Mark text={row.title} query={q} /></span>{row.sub && <span className="block truncate text-sm text-muted"><Mark text={row.sub} query={q} /></span>}</span>
                      <ArrowRight className={`size-3.5 shrink-0 text-muted ${on ? '' : 'opacity-0'}`} aria-hidden />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {q && !rows.length && !settled && <p role="status" className="px-3 py-7 text-center text-sm text-muted">Searching…</p>}
          {nothing && <div role="status" className="px-4 py-7 text-center text-sm text-muted"><Search className="mx-auto mb-2 size-7" aria-hidden /><p>Nothing matches “{q}”.<br />Try fewer words, or open the full results page to search with filters.</p><Button size="sm" variant="secondary" className="mt-3" onClick={seeAll}>Open full results</Button></div>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line bg-sunken px-4 py-2 text-xs text-muted">
          <span className="flex items-center gap-1"><kbd className="gh-kbd">↑</kbd><kbd className="gh-kbd">↓</kbd> move</span><span className="flex items-center gap-1"><kbd className="gh-kbd">Enter</kbd> open</span><span className="flex items-center gap-1"><kbd className="gh-kbd">Esc</kbd> close</span>
          {q && total > 0 && !error && <button type="button" onClick={seeAll} className="ml-auto font-semibold text-primary underline underline-offset-2 pointer-coarse:py-2.5">See all {total} {total === 1 ? 'result' : 'results'}</button>}
        </div>
      </div>
    </Dialog>
  );
}
