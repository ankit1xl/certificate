// featureos:global-header@1.0.0
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';

let named = null;
const UNSET = document.title; // the site's own title, before any page has set one
const listeners = new Set();
const set = (v) => { named = v; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** Names the record on this page in the breadcrumb. Pages that call useTitle(name) get this without it. */
export function useCrumb(name) {
  useEffect(() => {
    if (!name) return undefined;
    set(name);
    return () => set(null);
  }, [name]);
}

/** The record name for the current page, or null while it is loading. */
export function useRecordName() {
  const { pathname } = useLocation();
  const crumb = useSyncExternalStore(subscribe, () => named);
  const [title, setTitle] = useState({ path: pathname, text: document.title });
  useEffect(() => {
    // Remember which page set the title, so the previous page's title is never shown for this one.
    const seen = new MutationObserver(() => setTitle({ path: window.location.pathname, text: document.title }));
    seen.observe(document.querySelector('title'), { childList: true });
    return () => seen.disconnect();
  }, []);
  return crumb ?? (title.path === pathname && title.text !== UNSET ? title.text : null);
}
