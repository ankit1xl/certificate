// featureos:global-header@1.0.0
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';

const Context = createContext(null);
/** What the header, the palette and the shared pages have in common: palette, sign-out question, unread count. */
export const useShell = () => useContext(Context);

export function useUnread() {
  const toast = useToast();
  const [count, setCount] = useState(null);
  const [read, setRead] = useState({ ids: new Set(), all: 0 }); // read on this screen, before any list reloads
  const refresh = useCallback(() => api.get('/notifications/unread-count').then((r) => setCount(r.data.count)).catch(() => {}), []); // on failure the badge keeps its last number
  useEffect(() => {
    const whenVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    const timer = setInterval(whenVisible, 60_000);
    document.addEventListener('visibilitychange', whenVisible);
    window.addEventListener('focus', whenVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', whenVisible); window.removeEventListener('focus', whenVisible); };
  }, [refresh]);
  return useMemo(() => {
    const isRead = (n) => Boolean(n.readAt) || read.ids.has(n.id);
    return {
      count, isRead, allReadCount: read.all, // changes when everything was marked read, so open lists reload
      markRead(n) {
        if (isRead(n)) return;
        setRead((r) => ({ ...r, ids: new Set(r.ids).add(n.id) }));
        setCount((c) => Math.max(0, (c ?? 1) - 1));
        api.post(`/notifications/${n.id}/read`).catch(() => refresh());
      },
      async markAllRead(shown) {
        try { await api.post('/notifications/read-all'); setRead((r) => ({ ids: new Set([...r.ids, ...shown.map((n) => n.id)]), all: r.all + 1 })); setCount(0); } catch (error) { toast.error(error.message); }
      },
    };
  }, [count, read, refresh, toast]);
}
export const ShellProvider = Context.Provider;
