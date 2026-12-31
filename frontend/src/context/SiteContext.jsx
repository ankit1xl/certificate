// featureos:global-header@1.0.0
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '@/lib/hooks';

const Context = createContext(null);
export const useSite = () => useContext(Context);
const saved = window.certDisplay; // public/display.js, which has already applied the saved look

/** Organization details for every page, plus this device's display settings. */
export function SiteProvider({ children }) {
  const { data, reload } = useApi('/settings');
  const [display, setState] = useState(saved.read);
  const current = useRef(display);
  /** Applies at once. `keep: false` shows a choice without saving it, for the live colour preview. */
  const setDisplay = useCallback((changes, { keep = true } = {}) => {
    current.current = saved.clean({ ...current.current, ...changes });
    saved.apply(current.current);
    if (keep) saved.save(current.current);
    setState(current.current);
  }, []);
  useEffect(() => { // another tab changed the settings
    const sync = (e) => { if (e.key === saved.KEY) setDisplay(saved.read(), { keep: false }); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [setDisplay]);
  const icon = data?.faviconVersion;
  useEffect(() => {
    if (!icon) return;
    const link = document.querySelector('link[rel="icon"]');
    link.removeAttribute('type');
    link.href = `/api/favicon?v=${icon}`;
  }, [icon]);
  const value = useMemo(() => ({ site: data ?? { organizationName: '', allowStudentRegistration: false }, reload, display, setDisplay }), [data, reload, display, setDisplay]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
