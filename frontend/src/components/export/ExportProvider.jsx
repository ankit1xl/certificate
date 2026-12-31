/* featureos:export-anywhere@1.0.1 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { saveBlob } from '@/lib/api';
import ExportToast from './ExportToast';

const Context = createContext({ openExport: () => {} });
/** const { openExport } = useExport(); */
export const useExport = () => useContext(Context);

/** Holds the one export dialog of the application. It is given new content for each source, never copied. */
export function ExportProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const dialog = useRef(null);
  const [Content, setContent] = useState(null);
  const [request, setRequest] = useState(null);
  const [result, setResult] = useState(null);

  const openExport = useCallback((next) => {
    const opener = document.activeElement;
    import('./ExportDialog').then((m) => { setContent(() => m.default); setRequest({ ...next, opener, id: crypto.randomUUID() }); })
      .catch(() => toast.error('The export dialog could not be opened. Check your connection and try again.'));
  }, [toast]);
  const close = useCallback(() => setRequest(null), []);
  const finish = useCallback((done) => {
    if (done.blob) saveBlob(done.blob, done.filename);
    setResult({ ...done, id: crypto.randomUUID() });
  }, []);

  useEffect(() => { // runs once both dialogs are gone, so the button can take the focus back
    const opener = request?.opener;
    return () => { if (opener?.isConnected) opener.focus(); };
  }, [request]);

  // One person's export must not stay on screen for the next person to sign in.
  const owner = user?._id;
  useEffect(() => () => { setRequest(null); setResult(null); }, [owner]);

  const value = useMemo(() => ({ openExport }), [openExport]);
  return (
    <Context.Provider value={value}>
      {children}
      <dialog id="export-dialog" ref={dialog} aria-labelledby="export-dialog-h" onClose={close}
        className="ui-dialog m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-surface p-0 text-text min-[601px]:h-auto min-[601px]:max-h-[min(94dvh,950px)] min-[601px]:w-[min(940px,calc(100vw-2rem))] min-[601px]:rounded-[14px] min-[601px]:border min-[601px]:border-line min-[601px]:shadow-2xl">
        {request && Content && <Content key={request.id} dialog={dialog} request={request} onDone={finish} />}
      </dialog>
      <ExportToast result={result} onDismiss={() => setResult(null)} />
    </Context.Provider>
  );
}
