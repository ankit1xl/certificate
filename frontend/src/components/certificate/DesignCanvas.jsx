import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { heightOf, isCentred, moved, NAMES, PAGE, resized } from './design';

const Sheet = lazy(() => import('./Sheet'));
const percent = (v, of) => `${(v / of) * 100}%`;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The certificate as it will be printed, with a frame around everything that can be moved. */
export default function DesignCanvas({ file, elements, shown, selected, onSelect, onChange, qrMin, locked }) {
  const page = useRef(null);
  const from = useRef(null); // { key, x, y, element, resize }
  const [active, setActive] = useState(null);
  const [state, setState] = useState('waiting');
  const ready = useCallback((error) => setState(error ? 'failed' : 'ready'), []);

  const start = (key, resize) => (e) => {
    if (e.button) return;
    e.stopPropagation();
    onSelect(key);
    if (locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { key, resize, x: e.clientX, y: e.clientY, element: elements[key] };
  };
  const move = (e) => {
    const f = from.current;
    if (!f) return;
    const scale = PAGE.W / page.current.getBoundingClientRect().width;
    const dx = (e.clientX - f.x) * scale; const dy = (e.clientY - f.y) * scale;
    if (!active && Math.hypot(dx, dy) < 3) return; // a click only selects
    setActive(f.key);
    onChange(f.key, f.resize ? resized(f.element, f.element.w + dx, f.key === 'qr' ? qrMin : 20) : moved(f.element, f.element.x + dx, f.element.y + dy));
  };
  const stop = () => { from.current = null; setActive(null); };
  const keys = (key) => (e) => {
    const step = ARROWS[e.key];
    if (!step || locked) return;
    e.preventDefault();
    const by = e.shiftKey ? 10 : 1; const at = elements[key];
    onChange(key, moved(at, at.x + step[0] * by, at.y + step[1] * by, false));
  };

  return (
    <div ref={page} className="cert-page" style={{ aspectRatio: PAGE.W / PAGE.H }}>
      {file && <Suspense fallback={null}><Sheet file={file} onReady={ready} /></Suspense>}
      {state !== 'ready' && <p role={state === 'failed' ? 'alert' : 'status'} className="absolute inset-0 grid place-items-center p-6 text-center text-muted">{state === 'failed' ? 'The preview could not be drawn. Reload the page to try again.' : 'Preparing the preview…'}</p>}
      {shown.map((key) => {
        const e = elements[key]; const h = Math.max(heightOf(e), 9); const top = e.kind === 'line' ? e.y - h / 2 : e.y;
        return (
          <div key={key} className="cert-box" data-kind={e.kind} data-selected={selected === key || undefined} style={{ left: percent(e.x, PAGE.W), top: percent(top, PAGE.H), width: percent(e.w, PAGE.W), height: percent(h, PAGE.H) }}>
            <button type="button" aria-label={`${NAMES[key]}. Move with the arrow keys.`} aria-pressed={selected === key} title={NAMES[key]} className="absolute inset-0 cursor-move touch-none" onPointerDown={start(key)} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onFocus={() => onSelect(key)} onKeyDown={keys(key)} />
            {selected === key && !locked && <span aria-hidden className="cert-size" onPointerDown={start(key, true)} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} />}
          </div>
        );
      })}
      {active && isCentred(elements[active]) && <span aria-hidden className="cert-middle" />}
    </div>
  );
}
