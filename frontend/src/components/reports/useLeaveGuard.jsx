/* featureos:scheduled-reports-module@1.0.8 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '@/components/ui';

/**
 * Asks before unsaved work is lost: links, the browser's back button, and closing the tab.
 * The app uses a plain BrowserRouter, which has no blocker. So while there is unsaved work the same address sits twice
 * in the history: Back lands on the copy underneath, nothing unmounts, and the question can be asked.
 */
export default function useLeaveGuard(dirty) {
  const navigate = useNavigate();
  const [pending, setPending] = useState(null);
  const active = useRef(false);
  const doubled = useRef(false);
  useEffect(() => {
    active.current = dirty;
    if (dirty && !doubled.current) { doubled.current = true; window.history.pushState(window.history.state, ''); }
  }, [dirty]);

  useEffect(() => {
    const unload = (e) => { if (active.current) e.preventDefault(); };
    const click = (e) => {
      const a = e.target.closest?.('a[href]');
      if (!active.current || !a || a.target || e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.origin !== window.location.origin) return;
      if (a.hash && a.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setPending({ to: a.pathname + a.search });
    };
    const pop = () => {
      if (!doubled.current) return;
      if (active.current) { window.history.pushState(window.history.state, ''); setPending({ back: true }); } else { doubled.current = false; window.history.back(); }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    window.addEventListener('popstate', pop);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); window.removeEventListener('popstate', pop); };
  }, []);

  /** Leaves for good, first dropping the extra history entry so Back does not return here twice. */
  const exit = useCallback((to, options) => {
    active.current = false;
    if (!doubled.current) { navigate(to, options); return; }
    doubled.current = false;
    window.addEventListener('popstate', () => setTimeout(() => navigate(to, options)), { once: true });
    window.history.back();
  }, [navigate]);
  const leave = (to) => (active.current ? setPending({ to }) : exit(to));
  const go = () => {
    const p = pending;
    setPending(null);
    if (p.back) { active.current = false; doubled.current = false; window.history.go(-2); } else exit(p.to);
  };
  const dialog = pending && (
    <Modal title="Leave without saving?" onClose={() => setPending(null)}>
      <p className="text-muted">Your changes to this report have not been saved. If you leave now, they are lost.</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2"><Button variant="danger" onClick={go}>Leave without saving</Button><Button onClick={() => setPending(null)}>Keep editing</Button></div>
    </Modal>
  );
  return { dialog, exit, leave };
}
