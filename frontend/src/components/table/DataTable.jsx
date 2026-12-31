// featureos:table-standard-format1@1.8.2
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, Ellipsis, ListFilter, Rows3, Search, X } from 'lucide-react';
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import ExportButton from '@/components/export/ExportButton';
import { Button, Empty, ErrorState, Skeleton, Status } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { date, dateTime, money, number } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import { options as toOptions } from '@/lib/labels';
import BulkBar from './BulkBar';
import { ColumnsMenu, SortMenu } from './ColumnsMenu';
import FiltersDrawer from './FiltersDrawer';
import { countConditions, describe, isDate, isNumeric, queryRows } from './filters';
import { Menu, ToolButton } from './Popover';
import { PAGE_SIZES, sortText, useSource, useTablePrefs, useTableState } from './useTableState';

const cx = (...c) => c.filter(Boolean).join(' ');
const MAX_SELECT = 500;
const DENSITY = { default: { label: 'Standard' }, compact: { label: 'Compact', y: '0.25rem' }, roomy: { label: 'Roomy', y: '1.125rem' } };
const NONE = [];
const PAD = 'px-[var(--pad-cell-x,1.25rem)]';

const phoneQuery = matchMedia('(max-width: 639px)');
const watchPhone = (fn) => { phoneQuery.addEventListener('change', fn); return () => phoneQuery.removeEventListener('change', fn); };
const usePhone = () => useSyncExternalStore(watchPhone, () => phoneQuery.matches);

const asOption = (o) => (typeof o === 'object' ? o : { value: o, label: String(o) });
/** The page decides how a column looks; the server decides its type, options and what can be filtered or sorted. */
function merge(column, known, local) {
  const own = column.options ?? (column.status && toOptions(column.status));
  const listed = known?.options?.map(asOption);
  const options = listed ? listed.map((o) => ({ ...o, label: own?.find((x) => String(x.value) === String(o.value))?.label ?? o.label })) : own;
  return {
    ...column, type: known?.type ?? column.type ?? 'text', options, locked: Boolean(column.locked), value: column.value ?? ((r) => r[column.key]),
    sortable: column.sortable !== false && (local || Boolean(known?.sortable)), filterable: column.filterable !== false && (local || Boolean(known?.filterable)),
  };
}
function show(column, row) {
  if (column.cell) return column.cell(row) ?? '–';
  const v = column.value(row);
  if (v == null || v === '') return '–';
  if (column.status) return <Status of={column.status} value={v} />;
  if (column.type === 'money') return money(v);
  if (column.type === 'percent') return `${v}%`;
  if (column.type === 'number') return number(v);
  if (column.type === 'date') return date(v);
  if (column.type === 'datetime') return dateTime(v);
  if (column.options) return (Array.isArray(v) ? v : [v]).map((x) => column.options.find((o) => String(o.value) === String(x))?.label ?? x).join(', ') || '–';
  return String(v);
}

function SearchBox({ name, value, field, columns, onSearch, onField }) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setDraft(value); } // cleared or changed from outside
  useEffect(() => {
    if (draft.trim() === value) return undefined;
    const t = setTimeout(() => onSearch(draft.trim()), 350);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing should start the timer
  }, [draft]);
  const chosen = columns.find((c) => c.key === field);
  const scope = chosen?.label ?? 'Main columns';
  return (
    <div className="ui-search flex min-w-0 flex-[1_1_18rem] rounded-md border border-field bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary @3xl:max-w-xl">
      <label className="flex min-w-0 flex-1 items-center gap-2 pl-3"><Search className="size-4 shrink-0 text-muted" aria-hidden /><span className="sr-only">Search {name.toLowerCase()}{chosen && ` by ${chosen.label}`}</span>
        <input type="search" value={draft} maxLength={100} placeholder="Search" onChange={(e) => setDraft(e.target.value)} className="h-[calc(var(--control-h,2.75rem)-2px)] w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted/90" /></label>
      {columns.length > 1 && <Menu align="end" label="Search by" items={[{ key: '', label: 'Main columns' }, ...columns].map((c) => ({ key: c.key || 'all', label: c.label, checked: (chosen?.key ?? '') === c.key, onSelect: () => onField(c.key) }))}
        trigger={(p) => <ToolButton wide chevron label={`Search by: ${scope}`} text={<><span className="font-normal text-muted">Search by: </span>{scope}</>} className="h-[calc(var(--control-h,2.75rem)-2px)] max-w-[60%] rounded-l-none border-0 border-l border-line px-2.5 text-sm" {...p} />} />}
    </div>
  );
}

/** Shown once there is text in the box, so the setting is only asked for when it matters. */
function SearchEverywhere({ text }) {
  const { data: me } = useApi('/me');
  if (!me || me.searchEnabled === false) return null;
  return <p className="basis-full text-sm"><Link to={`/search?q=${encodeURIComponent(text)}`} className="font-semibold text-primary underline-offset-4 hover:underline">Search everything for “{text}”</Link></p>;
}

function Pages({ page, pages, onPage }) {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const b = 'grid h-9 min-w-9 place-items-center rounded-md border border-field bg-surface px-2 text-text hover:bg-sunken disabled:opacity-45';
  const go = (label, Icon, n, off, extra) => <button type="button" className={cx(b, extra)} aria-label={label} title={label} disabled={off} onClick={() => onPage(n)}><Icon className="size-4" aria-hidden /></button>;
  return (
    <nav aria-label="Pages" className="ui-pages flex items-center gap-1.5">
      {go('First page', ChevronsLeft, 1, page <= 1, 'max-sm:hidden')}{go('Previous page', ChevronLeft, page - 1, page <= 1)}
      <span className="flex items-center gap-1.5 max-sm:hidden">{near.map((n, i) => <span key={n} className="flex items-center gap-1.5">{i > 0 && n - near[i - 1] > 1 && <span aria-hidden>…</span>}<button type="button" aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)} className={cx(b, 'tabular-nums', n === page && 'border-primary bg-primary-soft font-semibold text-primary')}>{n}</button></span>)}</span>
      <span className="px-1 tabular-nums sm:hidden">Page {page} of {pages}</span>
      {go('Next page', ChevronRight, page + 1, page >= pages)}{go('Last page', ChevronsRight, pages, page >= pages, 'max-sm:hidden')}
    </nav>
  );
}

const RowMenu = ({ items, name, row }) => (items.length ? (
  <Menu align="end" label={`Actions for ${name}`} items={items.map((a) => ({ ...a, onSelect: () => a.onSelect(row) }))}
    trigger={(p) => <button type="button" aria-label={`Actions for ${name}`} title="Actions" className="ui-icon-btn grid size-9 place-items-center rounded-md text-muted hover:bg-sunken hover:text-text" {...p}><Ellipsis className="size-5 rotate-90" aria-hidden /></button>} />
) : null);

/**
 * The one table for record lists: toolbar, search with a scope, filters, sort, columns, density, export, selection, bulk and row actions, pages and every state.
 *
 * Data     url (server search, filters, sort, pages; params are always sent) or rows (all rows already loaded). source is the server's table key.
 * columns  [{ key, label, type, value?(row), cell?(row), status?, options?, align?, width?, fill?, hidden?, pinned?, locked?, filterable?, sortable?, stacked? }]
 *          key matches the source's column key. hidden: off until chosen under Columns. stacked: false leaves it out of the phone card.
 * rowActions   [{ key, label, onSelect(row), icon?, danger?, show?(row) }]
 * bulkActions  see BulkBar. quickFilters  [{ name, label, options?, type?: 'date' }] for the endpoint's own query parameters, such as ?status=pending. link: true keeps one out of the drawer until a link sets it.
 * onChanged()  called after a bulk action, for figures elsewhere on the page.
 * actions  extra toolbar buttons, or a function of { query, total }. ref  { reload() }. paramPrefix  needed when a page has two tables.
 */
export default function DataTable({
  source: sourceKey, name, columns: declared, url, rows, params, paramPrefix, quickFilters = NONE, rowActions = NONE, bulkActions = NONE, empty, title, titleAction, actions, footer,
  rowKey = (r) => r._id, rowName, defaultLimit = 20, memory, exportable = Boolean(sourceKey), busy, onChanged, ref,
}) {
  const local = !url;
  const toast = useToast();
  const phone = usePhone();
  const { source, ready } = useSource(sourceKey);
  const columns = useMemo(() => declared.map((c) => [c, source?.columns.find((x) => x.key === c.key)])
    .filter(([, known]) => !known?.locked) // locked on the server means this role may not see it
    .map(([c, known]) => merge(c, known, local)), [declared, source, local]);
  const filterable = useMemo(() => {
    const own = columns.filter((c) => c.filterable);
    if (local || !source) return own;
    // A column the page does not show can still be filtered.
    return source.columns.filter((c) => c.filterable).map((c) => own.find((x) => x.key === c.key) ?? merge(c, c, false));
  }, [columns, source, local]);
  const searchable = useMemo(() => filterable.filter((c) => c.type === 'text'), [filterable]);
  const state = useTableState({ prefix: paramPrefix, quickFilters, defaultLimit, memory });
  const prefs = useTablePrefs([sourceKey ?? url ?? name, paramPrefix].filter(Boolean).join(':'), columns);
  const { set, page, limit, sort, filter, search, searchField, quick } = state;
  const query = { search, searchField: search ? searchField : '', filter: filter ? JSON.stringify(filter) : '', sort: sortText(sort), ...quick, ...params };
  const result = useApi(url, { ...query, page, limit });

  const found = useMemo(() => (local ? queryRows(rows ?? NONE, columns, { search, searchField, filter, sort }) : NONE), [local, rows, columns, search, searchField, filter, sort]);
  const total = local ? found.length : result.meta?.total ?? result.data?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));
  const at = local ? Math.min(page, pages) : page;
  const items = local ? found.slice((at - 1) * limit, at * limit) : result.data ?? NONE;
  const loaded = local ? Boolean(rows) : Boolean(result.data);
  const loading = local ? Boolean(busy) : result.loading;
  const active = countConditions(filter) + Object.keys(quick).length;
  const filtered = active > 0 || Boolean(search);
  // Deleting the last row of the last page moves back instead of showing an empty page.
  useEffect(() => { if (!local && !loading && total > 0 && page > pages) set({ page: pages }); }, [local, loading, total, page, pages, set]);
  useImperativeHandle(ref, () => ({ reload: result.reload }), [result.reload]);

  const [selected, setSelected] = useState(() => new Map());
  const [selecting, setSelecting] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const canExport = exportable && Boolean(sourceKey);
  const selectable = bulkActions.length > 0 || canExport;
  // Rows that no longer match what is on screen must not be changed by a bulk action.
  const scope = JSON.stringify({ ...query, sort: '' });
  const [seenScope, setSeenScope] = useState(scope);
  if (seenScope !== scope) { setSeenScope(scope); setSelected(new Map()); }
  const pick = (list, on) => setSelected((prev) => { const next = new Map(prev); for (const r of list) if (on) next.set(rowKey(r), r); else next.delete(rowKey(r)); return next; });
  // The selection bar goes away with its button, so focus moves to the first checkbox instead of the top of the page.
  const box = useRef(null);
  const keep = (list) => { setSelected(new Map(list.map((r) => [rowKey(r), r]))); if (!list.length) requestAnimationFrame(() => { if (document.activeElement === document.body) box.current?.querySelector('th input, li input')?.focus({ preventScroll: true }); }); };
  const picked = items.filter((r) => selected.has(rowKey(r))).length;
  const pageFull = items.length > 0 && picked === items.length;
  const selectAll = async () => {
    if (local) { pick(found.slice(0, MAX_SELECT), true); return; }
    setSelecting(true);
    try {
      const all = [];
      for (let p = 1; all.length < Math.min(total, MAX_SELECT); p += 1) { const r = await api.get(url, { ...query, page: p, limit: 100 }); all.push(...r.data); if (!r.data.length) break; }
      pick(all.slice(0, MAX_SELECT), true);
    } catch (err) { toast.error(err.message); } finally { setSelecting(false); }
  };

  const { visible } = prefs;
  const main = columns.find((c) => c.locked) ?? columns[0];
  const nameOf = (r) => String(rowName?.(r) ?? main.value(r) ?? 'this row');
  const menuFor = (r) => rowActions.filter((a) => a.show?.(r) ?? true);
  const hasMenu = rowActions.length > 0;
  const sortBy = (key, add) => {
    const now = sort.find((s) => s.key === key);
    const next = !now ? { key, dir: 'asc' } : now.dir === 'asc' ? { key, dir: 'desc' } : null;
    set({ sort: sortText(add ? (now ? sort.map((s) => (s.key === key ? next : s)).filter(Boolean) : [...sort, next].slice(-5)) : next ? [next] : []) });
  };

  const known = (key) => !source || source.columns.some((c) => c.key === key);
  const shownKeys = visible.map((c) => c.key);
  // A list that is already in the browser is searched and filtered here, so its export names the rows instead of repeating the filter.
  const everything = `All ${name.toLowerCase()}`;
  const scopes = local
    ? [filtered ? !selected.size && { value: 'selected', label: 'Rows that match', count: total } : { value: 'filtered', label: everything }]
    : [{ value: 'filtered', label: filtered ? 'Rows that match' : everything, count: total }, filtered && !params && { value: 'all', label: everything }];
  const exportRequest = canExport && {
    source: sourceKey, name, itemsLabel: 'Columns', ids: local && filtered && !selected.size ? found.map(rowKey) : [...selected.keys()],
    items: (source?.columns ?? columns).map((c) => ({ key: c.key, label: columns.find((x) => x.key === c.key)?.label ?? c.label, locked: Boolean(source && c.locked) }))
      .toSorted((a, b) => (shownKeys.indexOf(a.key) + 1 || 999) - (shownKeys.indexOf(b.key) + 1 || 999)),
    scopes: [...scopes, selected.size > 0 && { value: 'selected', label: 'Selected rows', count: selected.size }].filter(Boolean),
    query: { ...(!local && { search, searchField: query.searchField, filter }), sort: sortText(sort.filter((s) => known(s.key))), params: { ...quick, ...params } },
  };

  // ---- pinned columns need the real width of the columns before them ----
  const scroller = useRef(null);
  const table = useRef(null);
  const [fit, setFit] = useState({ overflow: false, pin: true });
  const layoutKey = shownKeys.join() + prefs.density;
  useLayoutEffect(() => {
    const box = scroller.current; const t = table.current;
    if (!box || !t) return undefined;
    const measure = () => {
      let left = 0;
      for (const th of t.querySelectorAll('th[data-pin]')) { t.style.setProperty(`--pin-${th.dataset.pin}`, `${left}px`); left += th.offsetWidth; }
      const next = { overflow: box.scrollWidth > box.clientWidth + 1, pin: left < box.clientWidth * 0.6 };
      setFit((f) => (f.overflow === next.overflow && f.pin === next.pin ? f : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box); watch.observe(t);
    return () => watch.disconnect();
  }, [layoutKey, loaded, phone, items.length]);
  const pins = fit.pin ? [selectable && 'select', ...visible.filter((c) => c.pinned).map((c) => c.key)].filter(Boolean) : NONE;
  const stick = (key, head) => { const i = pins.indexOf(key); return i < 0 ? {} : { 'data-pin': head ? i : undefined, style: { left: `var(--pin-${i}, 0px)` }, pinned: cx('sticky z-[1]', fit.overflow && i === pins.length - 1 && 'border-r border-r-line') }; };

  const chips = [
    ...Object.entries(quick).map(([k, v]) => { const f = quickFilters.find((x) => x.name === k); return { key: `q-${k}`, text: `${f.label}: ${f.options?.find((o) => String(o.value) === v)?.label ?? (f.type === 'date' ? date(v) : `chosen ${f.label.toLowerCase()}`)}`, drop: () => set({ [k]: '' }) }; }),
    ...(filter?.conditions ?? NONE).map((c, i) => ({ key: `f-${i}`, text: describe(c, filterable), drop: () => { const rest = filter.conditions.filter((_, n) => n !== i); set({ filter: rest.length ? JSON.stringify({ ...filter, conditions: rest }) : '' }); } })),
  ];
  const tools = loaded || filtered || (result.error && result.error.code !== 'FORBIDDEN');
  const bare = loaded && !total && !filtered;
  const y = DENSITY[prefs.density]?.y;
  const align = (c) => (c.align ?? (isNumeric(c.type) ? 'right' : 'left')) === 'right';
  const cell = (c) => cx('border-b border-line py-[var(--pad-cell-y,0.75rem)] align-top', PAD, align(c) && 'text-right tabular-nums', (isNumeric(c.type) || isDate(c.type) || c.status || (c.type === 'enum' && !c.cell)) && 'whitespace-nowrap');

  return (
    <section ref={box} aria-label={title ?? name} data-table={sourceKey ?? name} className="ui-card ui-table @container min-w-0 rounded-lg border border-line bg-surface" style={y && { '--pad-cell-y': y }}>
      {title && <header className="flex flex-wrap items-center justify-between gap-2 px-[var(--pad-cell-x,1.25rem)] pt-4 pb-1"><h2 className="ui-card-title text-lg font-semibold">{title}</h2>{titleAction}</header>}
      {tools && !bare && (
        <div role="group" aria-label={`${name} tools`} className={cx('ui-table-tools flex flex-wrap items-center gap-2 border-b border-line py-3', PAD)}>
          <SearchBox name={name} value={search} field={searchField} columns={searchable} onSearch={(v) => set({ search: v })} onField={(v) => set({ searchField: v })} />
          <div className="flex flex-wrap items-center gap-2 @3xl:ml-auto">
            <ToolButton icon={ListFilter} label="Filters" count={active} aria-haspopup="dialog" aria-expanded={filtering} disabled={!ready && !local} onClick={() => setFiltering(true)} />
            <SortMenu columns={columns.filter((c) => c.sortable)} sort={sort} onChange={(s) => set({ sort: sortText(s) })} />
            <ColumnsMenu prefs={prefs} />
            <Menu align="end" label="Row height" items={Object.entries(DENSITY).map(([k, d]) => ({ key: k, label: d.label, checked: k === prefs.density, onSelect: () => prefs.save({ density: k }) }))} trigger={(p) => <ToolButton icon={Rows3} label="Row height" {...p} />} />
            {typeof actions === 'function' ? actions({ query: { ...query }, total }) : actions}
            {canExport && <ExportButton {...exportRequest} disabled={local && filtered && !found.length} className="h-[var(--control-h,2.75rem)] min-h-0!" />}
          </div>
          {search && !memory && <SearchEverywhere text={search} />}
        </div>
      )}
      {chips.length > 0 && (
        <div role="group" aria-label="Active filters" className={cx('flex flex-wrap items-center gap-2 border-b border-line py-2 text-sm', PAD)}>
          {chips.map((c, i) => <span key={c.key} className="contents">{i > 0 && c.key.startsWith('f-') && filter.match === 'any' && filter.conditions.length > 1 && c.key !== 'f-0' && <span className="text-muted">or</span>}<span className="ui-chip inline-flex max-w-full items-center rounded-md bg-primary-soft pl-2.5 text-primary"><span className="min-w-0 truncate" title={c.text}>{c.text}</span><button type="button" aria-label={`Remove filter: ${c.text}`} className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-sunken" onClick={c.drop}><X className="size-4" aria-hidden /></button></span></span>)}
          <Button size="sm" variant="ghost" onClick={state.clear}>Clear filters</Button>
        </div>
      )}
      {selected.size > 0 && <BulkBar selected={selected} total={total} pageFull={pageFull} canSelectAll={total > items.length} maxSelect={MAX_SELECT} selecting={selecting} onSelectAll={selectAll} onClear={() => keep(NONE)} onKeep={keep} actions={bulkActions} nameOf={nameOf} onChanged={() => { result.reload(); onChanged?.(); }}
        exportButton={canExport && <ExportButton {...exportRequest} scopes={exportRequest.scopes.toSorted((a, b) => (b.value === 'selected') - (a.value === 'selected'))} label="Export selected" size="sm" />} />}

      {result.error && loaded && <p role="alert" className={cx('border-b border-line bg-bad-soft py-2 text-sm text-bad', PAD)}>This list could not be refreshed, so it may be out of date. <button type="button" className="font-semibold underline" onClick={result.reload}>Try again</button></p>}
      {result.error && !loaded ? <><ErrorState error={result.error} retry={result.reload} />{(filtered || sort.length > 0) && result.error.code !== 'FORBIDDEN' && <p className="-mt-8 pb-10 text-center"><Button variant="ghost" onClick={() => { set({ sort: '', searchField: '' }); state.clear(); }}>Clear filters and sort</Button></p>}</>
        : !loaded ? <div role="status" aria-label="Loading" className={cx('space-y-3 py-5', PAD)}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
          : !items.length && !(total > 0) ? (filtered ? <Empty title="Nothing matches" text="Try other words or fewer filters."><Button variant="secondary" onClick={state.clear}>Clear search and filters</Button></Empty> : <Empty title={empty?.title ?? 'Nothing here yet'} text={empty?.text}>{empty?.action}</Empty>)
            : phone ? (
              <ul aria-label={name} aria-busy={loading || undefined} className={cx('divide-y divide-line', loading && 'opacity-60')}>
                {selectable && <li className={cx('flex items-center', PAD)}><label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-4 accent-primary" checked={pageFull} ref={(el) => { if (el) el.indeterminate = picked > 0 && !pageFull; }} onChange={(e) => pick(items, e.target.checked)} />Select all on this page</label></li>}
                {items.map((r) => { const first = visible.find((c) => c.locked) ?? visible[0]; const rest = visible.filter((c) => c !== first); const label = nameOf(r); const on = selected.has(rowKey(r)); return (
                  <li key={rowKey(r)} data-row={rowKey(r)} className={cx('py-3', PAD, on && 'bg-primary-soft')}>
                    <div className="flex items-start gap-3">{selectable && <label className="-my-1 -ml-2 grid size-9 shrink-0 place-items-center"><input type="checkbox" className="size-4 accent-primary" aria-label={`Select ${label}`} checked={on} onChange={(e) => pick([r], e.target.checked)} /></label>}<div className="min-w-0 flex-1 break-words">{show(first, r)}</div>{hasMenu && <div className="-my-1 -mr-2"><RowMenu items={menuFor(r)} name={label} row={r} /></div>}</div>
                    {rest.length > 0 && <dl className="mt-2 space-y-1.5">{rest.filter((c) => c.stacked !== false).map((c) => <div key={c.key} className="flex justify-between gap-4"><dt className="shrink-0 text-sm text-muted">{c.label}</dt><dd className="min-w-0 text-right break-words">{show(c, r)}</dd></div>)}</dl>}
                  </li>); })}
              </ul>
            ) : (
              <div ref={scroller} role={fit.overflow ? 'region' : undefined} aria-label={fit.overflow ? `${name}, scrolls sideways` : undefined} tabIndex={fit.overflow ? 0 : undefined} className="relative overflow-x-auto">
                <table ref={table} aria-busy={loading || undefined} className={cx('w-full border-separate border-spacing-0 text-left', loading && 'opacity-60')}>
                  <caption className="sr-only">{name}</caption>
                  <thead><tr className="text-sm text-muted">
                    {selectable && (() => { const { pinned, ...p } = stick('select', true); return <th scope="col" {...p} className={cx('w-11 border-b border-line bg-surface pl-[var(--pad-cell-x,1.25rem)]', pinned)}><label className="grid size-9 place-items-center"><input type="checkbox" className="size-4 accent-primary" aria-label="Select all on this page" checked={pageFull} ref={(el) => { if (el) el.indeterminate = picked > 0 && !pageFull; }} onChange={(e) => pick(items, e.target.checked)} /></label></th>; })()}
                    {visible.map((c) => {
                      const level = sort.findIndex((s) => s.key === c.key); const dir = sort[level]?.dir; const { pinned, style, ...p } = stick(c.key, true); const Icon = dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ChevronsUpDown;
                      return <th key={c.key} scope="col" {...p} aria-sort={c.sortable ? { asc: 'ascending', desc: 'descending' }[dir] ?? 'none' : undefined} style={{ ...style, minWidth: c.width, width: c.fill ? (visible.length === 1 ? '100%' : '45%') : c.width }} className={cx('border-b border-line bg-surface py-1.5 font-semibold whitespace-nowrap', PAD, align(c) && 'text-right', pinned)}>
                        {c.sortable ? <button type="button" title="Sort. Hold Shift to sort by several columns." onClick={(e) => sortBy(c.key, e.shiftKey)} className={cx('group/sort -mx-2 inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-semibold hover:bg-sunken hover:text-text', dir && 'text-text')}>{c.label}<Icon className={cx('size-3.5 shrink-0', !dir && 'opacity-45')} aria-hidden />{sort.length > 1 && level >= 0 && <span className="text-xs tabular-nums"><span className="sr-only">sort level </span>{level + 1}</span>}</button> : c.label}</th>;
                    })}
                    {hasMenu && <th scope="col" className={cx('w-12 border-b border-line bg-surface', fit.overflow && 'sticky right-0 z-[1] border-l border-l-line')}><span className="sr-only">Actions</span></th>}
                  </tr></thead>
                  <tbody>{items.map((r) => {
                    const key = rowKey(r); const on = selected.has(key); const label = nameOf(r); const bg = on ? 'bg-primary-soft' : 'bg-surface group-hover:bg-bg';
                    return <tr key={key} data-row={key} className="group">
                      {selectable && (() => { const { pinned, ...p } = stick('select'); return <td {...p} className={cx('border-b border-line pt-[calc(var(--pad-cell-y,0.75rem)-0.375rem)] pl-[var(--pad-cell-x,1.25rem)] align-top', bg, pinned)}><label className="grid size-9 place-items-center"><input type="checkbox" className="size-4 accent-primary" aria-label={`Select ${label}`} checked={on} onChange={(e) => pick([r], e.target.checked)} /></label></td>; })()}
                      {visible.map((c) => { const { pinned, ...p } = stick(c.key); return <td key={c.key} data-column={c.key} {...p} className={cx(cell(c), bg, pinned)}>{show(c, r)}</td>; })}
                      {hasMenu && <td className={cx('border-b border-line pt-[calc(var(--pad-cell-y,0.75rem)-0.375rem)] pr-2 pl-1 text-right align-top', bg, fit.overflow && 'sticky right-0 z-[1] border-l border-l-line')}><RowMenu items={menuFor(r)} name={label} row={r} /></td>}
                    </tr>;
                  })}</tbody>
                  {footer && !filtered && <tfoot><tr className="font-semibold">{selectable && <td className="bg-surface" />}{visible.map((c) => <td key={c.key} className={cx('py-[var(--pad-cell-y,0.75rem)]', PAD, align(c) && 'text-right tabular-nums')}>{footer(c)}</td>)}{hasMenu && <td />}</tr></tfoot>}
                </table>
              </div>
            )}
      {loaded && total > 0 && (
        <footer aria-label="Records" className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 text-sm text-muted', PAD, phone && 'border-t border-line')}>
          <p role="status" className="tabular-nums">{number((at - 1) * limit + 1)}–{number(Math.min(at * limit, total))} of {number(total)}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {total > PAGE_SIZES[0] && <label className="flex items-center gap-2">Rows per page<select value={limit} onChange={(e) => set({ limit: Number(e.target.value) === defaultLimit ? '' : e.target.value })} className="ui-input h-9 rounded-md border border-field bg-surface px-2 text-text">{PAGE_SIZES.map((n) => <option key={n}>{n}</option>)}</select></label>}
            {pages > 1 && <Pages page={at} pages={pages} onPage={(n) => set({ page: n === 1 ? '' : n })} />}
          </div>
        </footer>
      )}
      {filtering && <FiltersDrawer name={name} columns={filterable} filter={filter} quickFilters={quickFilters.filter((f) => !f.link || quick[f.name])} quick={quick} onClose={() => setFiltering(false)}
        onApply={({ filter: next, quick: simple }) => set({ filter: next ? JSON.stringify(next) : '', ...Object.fromEntries(quickFilters.map((f) => [f.name, simple[f.name] ?? ''])) })} />}
    </section>
  );
}
