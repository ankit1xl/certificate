/* featureos:export-anywhere@1.0.1 */
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Follows a long export until it finishes. A lost connection is tried again; a refused request is not. */
export function useExportJob(id) {
  const [state, setState] = useState({ id: null, job: null, error: null });
  useEffect(() => {
    if (!id) return undefined;
    const controller = new AbortController();
    let timer;
    let wait = 2000;
    const again = () => { wait = Math.min(wait * 1.3, 10_000); timer = setTimeout(check, wait); };
    async function check() {
      try {
        const { data } = await api.get(`/exports/jobs/${id}`, null, { signal: controller.signal });
        setState({ id, job: data, error: null });
        if (data.status === 'running') again();
      } catch (error) {
        if (controller.signal.aborted) return;
        if (!error.status || error.status >= 500 || error.status === 429) { setState((s) => ({ ...s, id, error })); again(); } else setState({ id, job: null, error });
      }
    }
    check();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id]);
  return state.id === id ? state : { job: null, error: null };
}
