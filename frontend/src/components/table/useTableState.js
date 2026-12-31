// featureos:table-standard-format1@1.8.2
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { parseFilter } from './filters';

export const PAGE_SIZES = [10, 20, 50, 100];
const STATE = ['search', 'searchField', 'filter', 'sort', 'page', 'limit'];
export const sortText = (sort) => sort.map((s) => `${s.key}:${s.dir}`).join(',');
const parseSort = (raw) => (raw ?? '').split(',').map((p) => p.split(':')).filter(([key]) => key).map(([key, dir]) => ({ key, dir: dir === 'desc' ? 'desc' : 'asc' })).slice(0, 5);

/**
 * Search, filters, sort and page live in the address bar, so a view can be linked and Back works.
 * A prefix keeps two tables on one page apart. memory keeps them out of the address bar, for tables inside a dialog.
 */
export function useTableState({ prefix, quickFilters, defaultLimit, memory }) {
  const [url, setUrl] = useSearchParams();
  const [local, setLocal] = useState(() => new URLSearchParams());
  const source = memory ? local : url;
  const names = quickFilters.map((f) => f.name).join();
  const at = useCallback((k) => (prefix ? `${prefix}_${k}` : k), [prefix]);
  const set = useCallback((changes) => {
    const apply = (prev) => {
      // The router's copy can be older than the address when two changes come close together, so the address itself is read.
      const next = new URLSearchParams(memory ? prev : window.location.search);
      if (!('page' in changes)) next.delete(at('page'));
      for (const [k, v] of Object.entries(changes)) if (v === '' || v == null) next.delete(at(k)); else next.set(at(k), v);
      return next;
    };
    if (memory) setLocal(apply); else setUrl(apply, { replace: true });
  }, [at, memory, setUrl]);
  const raw = JSON.stringify(Object.fromEntries([...STATE, ...names.split(',').filter(Boolean)].map((k) => [k, source.get(at(k)) ?? ''])));
  const state = useMemo(() => {
    const { search, searchField, filter, sort, page, limit, ...quick } = JSON.parse(raw);
    return {
      search, searchField, sort: parseSort(sort), filter: parseFilter(filter), page: Math.max(1, Math.trunc(Number(page)) || 1),
      limit: PAGE_SIZES.includes(Number(limit)) ? Number(limit) : defaultLimit, quick: Object.fromEntries(Object.entries(quick).filter(([, v]) => v)),
    };
  }, [raw, defaultLimit]);
  const clear = useCallback(() => set({ search: '', filter: '', ...Object.fromEntries(names.split(',').filter(Boolean).map((n) => [n, ''])) }), [set, names]);
  return { ...state, set, clear };
}

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; } };
/** Column order, visibility, pins and row height, remembered on this device for each table. */
export function useTablePrefs(id, columns) {
  const key = `table:${id}`;
  const [saved, setSaved] = useState(() => read(key));
  const save = useCallback((changes) => setSaved((prev) => {
    const next = changes ? { ...prev, ...changes } : { density: prev.density };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Private browsing: the choice lasts until the page closes. */ }
    return next;
  }), [key]);
  const known = columns.map((c) => c.key);
  const kept = (Array.isArray(saved.order) ? saved.order : []).filter((k) => known.includes(k));
  // A column added in a later release takes its usual place instead of disappearing.
  const order = [...kept];
  known.forEach((k, i) => { if (!order.includes(k)) order.splice(kept.length ? order.indexOf(known[i - 1]) + 1 : i, 0, k); });
  const byKey = Object.fromEntries(columns.map((c) => [c.key, c]));
  const choice = saved.shown ?? {};
  const all = order.map((k) => ({ ...byKey[k], shown: byKey[k].locked || (choice[k] ?? !byKey[k].hidden), pinned: (saved.pinned ?? {})[k] ?? Boolean(byKey[k].pinned) }));
  return {
    all, visible: [...all.filter((c) => c.shown && c.pinned), ...all.filter((c) => c.shown && !c.pinned)], density: saved.density ?? 'default',
    changed: Boolean(saved.order || saved.shown || saved.pinned), save, reset: () => save(null),
    show: (k, on) => save({ shown: { ...choice, [k]: on } }), pin: (k, on) => save({ pinned: { ...saved.pinned, [k]: on } }),
    move: (k, to) => { const next = order.filter((x) => x !== k); next.splice(to, 0, k); save({ order: next }); },
  };
}

const sources = new Map();
/** What the server allows for a table: types, options, filterable and sortable columns. Asked once per source. */
export function useSource(key) {
  const [found, setFound] = useState({});
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    if (!sources.has(key)) sources.set(key, api.get(`/exports/sources/${key}`).then((r) => r.data).catch(() => { sources.delete(key); return null; }));
    sources.get(key).then((data) => { if (live) setFound({ key, data }); });
    return () => { live = false; };
  }, [key]);
  return { source: found.key === key ? found.data : null, ready: !key || found.key === key };
}
