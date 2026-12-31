import { useEffect, useState } from 'react';

/** Whole seconds until a moment (in ms), counting down to 0. */
export function useCountdown(until) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => { const t = Date.now(); setNow(t); if (t >= until) clearInterval(timer); };
    const timer = setInterval(tick, 500);
    tick();
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(0, Math.ceil((until - now) / 1000));
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
