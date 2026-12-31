// featureos:global-header@1.0.0
// featureos:draggable-sidebar@1.1.1
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { forget, readStored, recentSearches, store } from '@/components/header/storage';
import { api, refreshSession, setAccessToken, setSessionEndHandler } from '@/lib/api';

const Context = createContext(null);
const PENDING = 'cert.signOutPending';
export const useAuth = () => useContext(Context);
export const homeFor = (user) => ({ student: '/student/dashboard', partner: '/partner/dashboard' })[user?.role] ?? '/admin/dashboard';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setSessionEndHandler(() => { recentSearches.clear(); setUser(null); });
    // A sign-out the server never heard about is finished before anything else, or a reload would sign the person back in.
    const start = readStored(PENDING, false) ? api.post('/auth/logout').then(() => { forget(PENDING); }) : refreshSession().then(setUser);
    start.catch(() => {}).finally(() => setReady(true));
  }, []);
  const login = useCallback(async (values) => {
    const { data } = await api.post('/auth/login', values);
    forget(PENDING);
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);
  const logout = useCallback(async () => {
    recentSearches.clear();
    const tooSlow = new Promise((_, reject) => { setTimeout(reject, 8000); });
    try { await Promise.race([api.post('/auth/logout'), tooSlow]); } catch { store(PENDING, true); }
    setAccessToken(null);
    setUser(null);
  }, []);
  const owner = useRef(null);
  const waiting = useRef({});
  useEffect(() => { owner.current = user?._id ?? null; }, [user]);
  /** Saves one choice of this person on their account. Quick changes go one after the other and only the newest is sent. */
  const savePreference = useCallback((key, value) => {
    const line = (waiting.current[key] ??= { last: Promise.resolve(), turn: 0 });
    const id = owner.current; const turn = (line.turn += 1);
    line.last = line.last.catch(() => {}).then(async () => {
      if (turn !== line.turn || owner.current !== id) return; // a newer change follows, or somebody else signed in
      const { data } = await api.put(`/me/preferences/${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, { value });
      setUser((u) => (u?._id === id ? { ...u, preferences: { ...u.preferences, [key]: data.value } } : u));
    });
    return line.last;
  }, []);
  const value = useMemo(() => ({
    user, ready, login, logout, savePreference,
    can: (permission) => user?.role === 'super_admin' || Boolean(user?.permissions?.some((p) => p === permission || p === permission.replace('.view', '.manage'))),
  }), [user, ready, login, logout, savePreference]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
