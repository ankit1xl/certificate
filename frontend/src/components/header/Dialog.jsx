// featureos:global-header@1.0.0
import { useEffect, useLayoutEffect, useRef } from 'react';

/** Native modal dialog without a title bar. Escape, the backdrop and the browser's own close all call onClose; focus goes back to where it was. */
export default function Dialog({ onClose, onEscape = onClose, className = '', children, ...rest }) {
  const ref = useRef(null);
  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; });
  useLayoutEffect(() => {
    const el = ref.current;
    const from = document.activeElement;
    el.showModal();
    const closed = () => { if (!el.open) latest.current(); }; // the browser may close it without asking
    el.addEventListener('close', closed);
    return () => { el.removeEventListener('close', closed); el.close(); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);
  return (
    <dialog ref={ref} className={`gh-dialog ${className}`} {...rest}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onEscape(); } }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onEscape(); } }}
      onPointerDown={(e) => { if (e.target === ref.current) onClose(); }}>
      {children}
    </dialog>
  );
}
