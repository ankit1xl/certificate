// featureos:global-header@1.0.0
import { CircleAlert, Lock, Search as SearchIcon, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Dialog from '@/components/header/Dialog';
import { readSearch } from '@/components/header/logic';
import Mark from '@/components/header/Mark';
import { moduleIcon, moduleLabel } from '@/components/header/modules';
import { roleName } from '@/components/header/Profile';
import { useShell } from '@/components/header/Shell';
import { Badge, Button, Field, PageHeader } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { date as showDate, inputDate } from '@/lib/format';
import { useTitle } from '@/lib/hooks';

const SIZE = 8;
const FACETS = [['module', 'Module'], ['type', 'Type'], ['status', 'Status']];
const DATE_OPTIONS = [{ value: '', label: 'Any time' }, { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: 'custom', label: 'Custom…' }];
const SORTS = [{ value: 'relevance', label: 'Most relevant' }, { value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }];
const nameOf = (facet, value) => (facet === 'module' ? moduleLabel(value) : value);

/** Every page up to `page`, one request each, keeping what is already on screen when only `page` grows. */
function useSearch(state, onInvalid) {
  const { page, datesReady, ...rest } = state;
  const base = rest.q && datesReady ? JSON.stringify(rest) : null;
  const [result, setResult] = useState({ base: null, pages: [], error: null, tried: 0 });
  const [attempt, setAttempt] = useState(0);
  const have = result.base === base ? result.pages.length : 0;
  useEffect(() => {
    if (!base || have >= page) return undefined;
    const stop = new AbortController();
    const p = JSON.parse(base);
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) for (const x of [v].flat()) if (x) query.append(k, x);
    const load = (n) => { const all = new URLSearchParams(query); all.set('page', n); return api.get(`/search?${all}`, null, { signal: stop.signal }).then((r) => r.data); };
    Promise.all(Array.from({ length: page - have }, (_, i) => load(have + i + 1)))
      .then((fresh) => setResult((r) => ({ base, pages: r.base === base ? [...r.pages, ...fresh] : fresh, error: null })))
      .catch((error) => { if (stop.signal.aborted) return; if (error.status === 422) onInvalid(); setResult((r) => ({ base, pages: r.base === base ? r.pages : [], error })); });
    return () => stop.abort();
  }, [base, page, have, attempt, onInvalid]);
  const current = result.base === base;
  return { pages: current ? result.pages : [], last: result.pages.at(-1), error: current ? result.error : null, loading: Boolean(base) && have < page && !(current && result.error), retry: () => { setResult((r) => ({ ...r, error: null })); setAttempt((n) => n + 1); } };
}

function Filters({ state, facets, set, clear, count, today }) {
  const toggle = (facet, value) => set({ [facet]: state[facet].includes(value) ? state[facet].filter((v) => v !== value) : [...state[facet], value] });
  const badDates = state.date === 'custom' && !state.datesReady && state.from && state.to;
  return (
    <>
      {FACETS.map(([facet, title]) => {
        const values = facets?.[facet] ?? [];
        const all = [...values, ...state[facet].filter((v) => !values.some((x) => x.value === v)).map((value) => ({ value, count: 0 }))]; // a ticked value never disappears
        return all.length > 0 && (
          <fieldset key={facet} className="mb-3.5 border-b border-line pb-3.5"><legend className="ui-legend mb-1 text-xs font-semibold tracking-wide text-muted uppercase">{title}</legend>
            {all.map(({ value, count: n }) => <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-1 text-sm hover:bg-sunken pointer-coarse:min-h-11"><input type="checkbox" name={facet} value={value} checked={state[facet].includes(value)} onChange={() => toggle(facet, value)} className="size-4 shrink-0 accent-primary" /><span className="min-w-0 flex-1 truncate">{nameOf(facet, value)}</span><span className="text-muted tabular-nums">{n}</span></label>)}
          </fieldset>
        );
      })}
      <Field label="Updated" as="select" options={DATE_OPTIONS} value={state.date} onChange={(e) => set({ date: e.target.value, from: '', to: '' })} />
      {state.date === 'custom' && <><Field className="mt-2.5" label="From" type="date" max={state.to || today} value={state.from} onChange={(e) => set({ from: e.target.value })} /><Field className="mt-2.5" label="To" type="date" min={state.from} max={today} value={state.to} error={badDates ? 'Choose dates in order, not in the future' : undefined} hint={state.from && state.to ? undefined : 'Pick both dates'} onChange={(e) => set({ to: e.target.value })} /></>}
      <Button size="sm" variant="secondary" className="mt-3.5 w-full" disabled={!count} onClick={clear}>Clear all filters</Button>
    </>
  );
}
const Panel = ({ icon: Icon, title, children, role }) => <div role={role} className="ui-card flex flex-col items-center gap-2 rounded-xl border border-line bg-surface px-6 py-13 text-center"><Icon className="ui-state-icon size-8 text-muted" aria-hidden /><h2 className="font-semibold break-words">{title}</h2>{children}</div>;

function Result({ item, q }) {
  const Icon = moduleIcon(item.module);
  return (
    <li className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-sunken/50">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sunken text-muted"><Icon className="size-4" aria-hidden /></span>
      <div className="min-w-0 flex-1"><Link to={item.href} className="font-semibold break-words underline-offset-4 hover:underline"><Mark text={item.title} query={q} /></Link>{item.sub && <p className="text-sm break-words text-muted"><Mark text={item.sub} query={q} /></p>}<p className="mt-0.5 text-sm text-muted">{moduleLabel(item.module)} · {item.type}</p></div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 max-[620px]:hidden">{item.status && <Badge tone={item.tone}>{item.status}</Badge>}<span className="text-sm whitespace-nowrap text-muted tabular-nums">{showDate(item.date)}</span></div>
    </li>
  );
}

export default function Search() {
  useTitle('Search results');
  const { user } = useAuth();
  const { openPalette } = useShell();
  const [params, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(false);
  const today = inputDate(new Date());
  const state = useMemo(() => readSearch(params, today), [params, today]);
  const { q } = state;

  const set = useCallback((changes) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (!('page' in changes)) next.delete('page');
    for (const [k, v] of Object.entries(changes)) { next.delete(k); for (const x of [v].flat()) if (x) next.append(k, x); }
    return next;
  }, { replace: true }), [setParams]);
  const clear = useCallback(() => set({ module: [], type: [], status: [], date: '', from: '', to: '' }), [set]);
  const dropBad = useCallback(() => set({ date: '', from: '', to: '', sort: '' }), [set]);
  const { pages, last, error, loading, retry } = useSearch(state, dropBad);

  const items = pages.flatMap((p) => p.items);
  const total = pages.at(-1)?.total ?? 0;
  const results = useRef(null);
  const from = useRef(null); // the first new row after Show more, where the keyboard goes on
  useEffect(() => { if (from.current !== null && items.length > from.current) { results.current?.children[from.current]?.querySelector('a')?.focus({ preventScroll: true }); from.current = null; } }, [items.length]);
  const limited = pages.at(-1)?.limited;
  const facets = (pages.at(-1) ?? last)?.facets; // the old filters stay in place while new results load
  const chips = [
    ...FACETS.flatMap(([facet, title]) => state[facet].map((v) => ({ key: `${facet} ${v}`, text: `${title}: ${nameOf(facet, v)}`, remove: () => set({ [facet]: state[facet].filter((x) => x !== v) }) }))),
    ...(state.date ? [{ key: 'date', text: `Updated: ${state.date === 'custom' ? (state.datesReady ? `${showDate(state.from)} to ${showDate(state.to)}` : 'Custom') : DATE_OPTIONS.find((o) => o.value === state.date).label}`, remove: () => set({ date: '', from: '', to: '' }) }] : []),
  ];
  const filters = <Filters state={state} facets={facets} set={set} clear={clear} count={chips.length} today={today} />;

  if (!q) return <><PageHeader title="Search results" /><Panel icon={SearchIcon} title="Search for anything you can open"><p className="max-w-md text-sm text-muted">Look up a name, a reference, an email address or a title.</p><Button className="mt-2" onClick={openPalette}>Search</Button></Panel></>;
  const waitingForDates = state.date === 'custom' && !state.datesReady;
  return (
    <>
      <PageHeader title="Search results" text={<>Showing everything matching <b className="font-semibold break-words text-text">{q}</b> across every module you can see.</>} />
      <div className="grid items-start gap-5 min-[901px]:grid-cols-[232px_minmax(0,1fr)]">
        <aside aria-label="Filter results" className="ui-card sticky top-[calc(var(--header-h)+16px)] max-h-[calc(100dvh-var(--header-h)-32px)] overflow-y-auto rounded-xl border border-line bg-surface p-3.5 max-[900px]:hidden">{filters}</aside>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" className="min-[901px]:hidden pointer-coarse:min-h-11" aria-haspopup="dialog" onClick={() => setSheet(true)}>Filters ({chips.length})</Button>
            <p role="status" className="mr-auto min-w-0 text-sm break-words text-muted">{pages.length > 0 ? <><b className="text-text tabular-nums">{total}</b> {total === 1 ? 'result' : 'results'} for “{q}”</> : loading ? 'Searching…' : ''}</p>
            <select aria-label="Sort results" value={state.sort} onChange={(e) => set({ sort: e.target.value === 'relevance' ? '' : e.target.value })} className="ui-input h-9 rounded-md border border-field bg-surface px-2 text-sm pointer-coarse:h-11 pointer-coarse:text-base">{SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
          </div>
          {chips.length > 0 && <ul aria-label="Active filters" className="mb-3 flex flex-wrap gap-2">{chips.map((c) => <li key={c.key} className="flex min-h-8 items-center gap-1 rounded-full bg-primary-soft pr-1.5 pl-3 text-sm font-medium text-primary">{c.text}<button type="button" aria-label={`Remove filter ${c.text}`} onClick={c.remove} className="grid size-6 place-items-center rounded-full hover:bg-surface pointer-coarse:size-10"><X className="size-3.5" aria-hidden /></button></li>)}</ul>}
          {limited && <p className="mb-3 flex gap-2 text-sm text-muted"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden />Your role ({roleName(user.role)}) does not include every module, so some records are left out of search.</p>}
          {waitingForDates ? <Panel icon={SearchIcon} title="Pick both dates to see results" />
            : error && !items.length ? <Panel role="alert" icon={CircleAlert} title={error.status === 429 ? 'Too many searches' : 'Search is unavailable'}><p className="max-w-md text-sm text-muted">{error.status === 429 ? 'Wait a few seconds, then try again.' : 'The search service did not answer. Your data is safe. Only search is affected.'}</p><Button className="mt-2" onClick={retry}>Try again</Button></Panel>
              : loading && !items.length ? <div aria-hidden className="ui-card rounded-xl border border-line bg-surface p-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="mb-3.5 grid grid-cols-[32px_1fr_80px] items-center gap-3 last:mb-0"><span className="gh-shimmer h-8 rounded-lg" /><span className="gh-shimmer h-3 rounded-full" /><span className="gh-shimmer h-3 w-1/2 rounded-full" /></div>)}</div>
                : items.length ? <>
                  <ul ref={results} aria-label="Results" className="ui-card overflow-hidden rounded-xl border border-line bg-surface">{items.map((i) => <Result key={`${i.module} ${i.id}`} item={i} q={q} />)}</ul>
                  {error && <p role="alert" className="mt-3 text-center text-sm text-bad">{error.status === 429 ? 'Too many searches. Try again in a few seconds.' : 'More results could not be loaded.'} <button type="button" className="font-semibold underline" onClick={retry}>Try again</button></p>}
                  {!error && items.length < total && <div className="flex justify-center p-3.5"><Button size="sm" variant="secondary" className="pointer-coarse:min-h-11" busy={loading} onClick={() => { from.current = items.length; set({ page: String(pages.length + 1) }); }}>Show {Math.min(SIZE, total - items.length)} more of {total}</Button></div>}
                </> : <Panel icon={SearchIcon} title={`Nothing matches “${q}”`}><p className="max-w-md text-sm text-muted">Search looks at names, references, email addresses and titles, not the contents of files.</p><ul className="mt-2 list-inside list-disc space-y-1 text-left text-sm text-muted"><li>Check the spelling, or try fewer words.</li><li>Clear a filter. Filters narrow the search further.</li><li>Reference numbers work in full.</li></ul>{chips.length > 0 && <Button size="sm" variant="secondary" className="mt-3" onClick={clear}>Clear all filters</Button>}</Panel>}
        </div>
      </div>
      {sheet && <Dialog aria-label="Filter results" onClose={() => setSheet(false)} className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl p-0"><div className="p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Filters</h2><Button size="sm" className="pointer-coarse:min-h-11" onClick={() => setSheet(false)}>Show results</Button></div>{filters}</div></Dialog>}
    </>
  );
}
