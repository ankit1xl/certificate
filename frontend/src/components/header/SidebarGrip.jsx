// featureos:draggable-sidebar@1.1.1
import { useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { readWidth, WIDTH } from './order';

/** The person's own width. It follows the pointer or the keys and is saved once, on release. */
export function useSidebarWidth() {
  const { user, savePreference } = useAuth();
  const toast = useToast();
  const [live, setLive] = useState(null);
  const saved = readWidth(user.preferences?.sidebarWidth);
  return {
    now: live ?? saved, live: live !== null,
    set: (v) => setLive(readWidth(v)),
    cancel: () => setLive(null),
    save(v) {
      const value = readWidth(v);
      const done = () => setLive((l) => (l === value ? null : l)); // unless it is being changed again
      if (value === saved) { setLive(null); return; }
      setLive(value);
      savePreference('sidebarWidth', value).catch(() => toast.error('The menu width could not be saved, so it is back to what it was.')).then(done);
    },
  };
}

const KEYS = { ArrowLeft: (v) => v - WIDTH.step, ArrowRight: (v) => v + WIDTH.step, Home: () => WIDTH.min, End: () => WIDTH.max, Enter: () => WIDTH.usual };

/** The handle on the right edge. It changes the width and does nothing else. */
export default function SidebarGrip({ width }) {
  const from = useRef(null); // where the pointer went down, and how wide the menu was
  const pressed = useRef(false);
  const [held, setHeld] = useState(false);
  const at = (e) => from.current.width + e.clientX - from.current.x;
  const drop = () => { from.current = null; setHeld(false); };
  const commit = () => { if (pressed.current) { pressed.current = false; width.save(width.now); } };
  return (
    <button type="button" role="separator" aria-orientation="vertical" aria-label="Menu width" aria-valuemin={WIDTH.min} aria-valuemax={WIDTH.max} aria-valuenow={width.now} title="Drag to resize. Double-click to reset."
      data-held={held || undefined} className="side-grip"
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, width: width.now }; setHeld(true); }}
      onPointerMove={(e) => { if (from.current) width.set(at(e)); }}
      onPointerUp={(e) => { if (from.current) { const v = at(e); drop(); width.save(v); } }}
      onPointerCancel={() => { drop(); width.cancel(); }}
      onDoubleClick={() => width.save(WIDTH.usual)}
      onKeyDown={(e) => { const next = KEYS[e.key]; if (next) { e.preventDefault(); pressed.current = true; width.set(next(width.now)); } }}
      onKeyUp={(e) => { if (KEYS[e.key]) commit(); }} onBlur={commit} />
  );
}
