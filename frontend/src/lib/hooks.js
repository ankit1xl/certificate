// featureos:draggable-sidebar@1.1.1
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';
import { useToast } from '@/context/ToastContext';
import { api } from './api';

/** Loads data for a URL. Cancels stale requests and keeps old data on screen while refreshing. Pass null to skip. */
export function useApi(url, params) {
  const key = url && JSON.stringify([url, params ?? {}]);
  const [state, setState] = useState({ key: null, data: null, meta: null, error: null });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const [u, p] = JSON.parse(key);
    api.get(u, p, { signal: controller.signal })
      .then((r) => setState({ key, data: r.data, meta: r.meta, error: null }))
      .catch((error) => { if (!controller.signal.aborted) setState((s) => ({ ...s, key, error, data: s.key === key ? s.data : null })); });
    return () => controller.abort();
  }, [key, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, loading: Boolean(key) && state.key !== key, reload };
}

/** Runs a change: tracks progress, blocks double clicks, and reports the outcome. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const run = useCallback(async (fn, { name = true, success } = {}) => {
    setBusy(name);
    try {
      const result = await fn();
      const message = success ?? result?.message;
      if (message) toast.success(message);
      return { ok: true, data: result?.data };
    } catch (error) {
      toast.error(error.message);
      return { ok: false, error };
    } finally {
      setBusy(null);
    }
  }, [toast]);
  return { run, busy };
}

/** Opens a native modal dialog while it is mounted, returns focus afterwards, and keeps it open when onClose refuses. */
export function useDialog(ref, onClose) {
  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; });
  useLayoutEffect(() => {
    const el = ref.current;
    const from = document.activeElement;
    el.showModal();
    // A second Escape closes the dialog without asking. If the page still wants it, it comes back instead of staying hidden.
    const closed = () => { if (el.open) return; latest.current(); requestAnimationFrame(() => { if (el.isConnected && !el.open) el.showModal(); }); };
    el.addEventListener('close', closed);
    return () => { el.removeEventListener('close', closed); el.close(); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, [ref]);
}

/** React Hook Form + Zod, with server field errors shown next to their fields. */
export function useZodForm(schema, defaultValues) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues });
  const { setError, handleSubmit } = form;
  const submit = (save) => handleSubmit(async (values) => {
    try {
      await save(values);
    } catch (error) {
      let placed = false;
      for (const [field, message] of Object.entries(Array.isArray(error.details) ? {} : error.details ?? {})) {
        if (field in (defaultValues ?? {}) && typeof message === 'string') { setError(field, { message }, { shouldFocus: !placed }); placed = true; }
      }
      if (!placed) setError('root', { message: error.message });
    }
  });
  return { ...form, submit };
}
const meta = (selector, value) => { const tag = document.head.querySelector(selector); if (tag) tag.content = value; };
/** The tab title. On public pages the preview tags, made by lib/preview.js, follow it. */
export function useTitle(title, description) {
  useEffect(() => {
    if (!title) return;
    document.title = title;
    meta('meta[property="og:title"]', title);
    if (!description) return;
    meta('meta[name="description"]', description);
    meta('meta[property="og:description"]', description);
  }, [title, description]);
}

/** Whether a media query is true right now. */
export function useMedia(query) {
  const watch = useCallback((changed) => { const m = matchMedia(query); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); }, [query]);
  return useSyncExternalStore(watch, () => matchMedia(query).matches);
}
