/* featureos:scheduled-reports-module@1.0.8 */
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';

/**
 * Posts body to url once typing settles. A newer body cancels the request before it, so an old answer never wins.
 * The last good answer stays on screen while the next one is made. Pass null to do nothing.
 */
export default function usePosted(url, body, delay = 600) {
  const key = body && JSON.stringify([url, body]);
  const [state, setState] = useState({ key: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const first = useRef(true);
  const done = useRef(null);
  useEffect(() => {
    if (!key || done.current === key) return undefined; // coming back to a format that is already up to date
    const controller = new AbortController();
    const wait = first.current ? 0 : delay;
    const timer = setTimeout(() => {
      first.current = false;
      const [to, data] = JSON.parse(key);
      api.post(to, data, { signal: controller.signal })
        .then((r) => { if (!controller.signal.aborted) { done.current = key; setState({ key, data: r.data, error: null }); } })
        .catch((error) => { if (!controller.signal.aborted) { done.current = null; setState((s) => ({ key, data: s.data, error })); } });
    }, wait);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, delay, attempt]);
  const settled = state.key === key;
  return { data: state.data, error: settled ? state.error : null, loading: Boolean(key) && !settled, retry: () => { first.current = true; setState((s) => ({ ...s, key: null, error: null })); setAttempt((n) => n + 1); } };
}
