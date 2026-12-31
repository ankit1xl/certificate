// featureos:global-header@1.0.0
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui';
import { cycleTab, useEscape } from './escape';
import { hexToHsv, hsvToHex } from './logic';
import { recentColours } from './storage';

const { cleanHex, mix } = window.certDisplay;
const GREYS = ['#111111', '#3a3a3a', '#666666', '#999999', '#c4c4c4', '#e6e6e6', '#f5f5f5', '#ffffff'];
const HUES = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00897b', '#1e88e5', '#5e35b1', '#d81b60'];
const toward = (to, share) => HUES.map((h) => mix(h, to, 1 - share));
const FIRST = [...GREYS, ...HUES, ...toward('#ffffff', 0.75), ...toward('#ffffff', 0.45), ...toward('#000000', 0.3), ...toward('#000000', 0.55)];
const EXTRA = [...toward('#ffffff', 0.9), ...toward('#000000', 0.75), '#f0abfc', '#a5f3fc', '#fde68a', '#bbf7d0', '#fecaca', '#c7d2fe', '#e9d5ff', '#fed7aa'];
const tick = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#000000' : '#ffffff'; };
const clamp = (v, max) => Math.min(max, Math.max(0, v));

function Swatch({ hex, current, label = hex, className = '', onPick }) {
  const on = hex === current;
  return <button type="button" aria-label={label} aria-pressed={on} onClick={() => onPick(hex)} style={{ background: hex, color: tick(hex) }} className={`grid h-8 place-items-center rounded-md text-xs leading-none font-extrabold shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] transition-transform hover:scale-115 sm:size-[22px] pointer-coarse:sm:size-8 ${className}`}>{on && <span aria-hidden>✓</span>}</button>;
}

/** Choosing one colour with the whole page as the preview. onChange applies it live, onDone(keep) ends. */
export default function ColourPicker({ start, theme, anchor, beside, onChange, onDone }) {
  const box = useRef(null);
  const [hsv, setHsv] = useState(() => hexToHsv(start));
  const [code, setCode] = useState(start);
  const [more, setMore] = useState(false);
  const [recent] = useState(recentColours.read);
  const [place, setPlace] = useState({ opacity: 0, top: 0 }); // placed before it is painted, and focusable meanwhile
  const hex = hsvToHex(hsv);
  const readable = window.certDisplay.contrast(hex, window.certDisplay.PAGE[theme]) >= 3;

  const pick = (next) => { const h = hsvToHex(next); setHsv(next); setCode(h); onChange(h); };
  const pickHex = (h) => { setHsv(hexToHsv(h)); setCode(cleanHex(h)); onChange(cleanHex(h)); };
  const type = (value) => { setCode(value); const h = cleanHex(value); if (h) { setHsv(hexToHsv(h)); onChange(h); } };
  const choose = () => { recentColours.add(hex); onDone(hex); };
  const cancel = useRef(null);
  useEffect(() => { cancel.current = () => onDone(null); });

  useLayoutEffect(() => {
    const put = () => {
      const el = box.current;
      const screen = document.documentElement.clientWidth;
      if (screen < 640) { setPlace({ left: 8, right: 8, bottom: 8, maxHeight: '85dvh' }); return; }
      const panel = beside.current.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = el;
      const room = window.innerHeight - 8;
      if (panel.left - 8 - w >= 8) { setPlace({ left: panel.left - 8 - w, top: Math.max(8, Math.min(panel.top, room - h)), maxHeight: room - 8 }); return; }
      const under = anchor.current.getBoundingClientRect().bottom + 8;
      setPlace({ left: Math.max(8, Math.min(panel.left, screen - w - 8)), top: Math.max(8, Math.min(under, room - h)), maxHeight: room - 8 });
    };
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, [anchor, beside, more]);
  useEffect(() => {
    box.current.querySelector('[role=slider]').focus({ preventScroll: true });
    const outside = (e) => { if (!box.current?.contains(e.target) && !beside.current?.contains(e.target)) cancel.current(); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [beside]);
  useEscape(true, () => onDone(null));

  const drag = (read) => ({
    onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); read(e); },
    onPointerMove: (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) read(e); },
  });
  const inSquare = (e) => { const r = e.currentTarget.getBoundingClientRect(); pick({ ...hsv, s: clamp(((e.clientX - r.left) / r.width) * 100, 100), v: 100 - clamp(((e.clientY - r.top) / r.height) * 100, 100) }); };
  const inHue = (e) => { const r = e.currentTarget.getBoundingClientRect(); pick({ ...hsv, h: clamp(((e.clientY - r.top) / r.height) * 360, 359.9) }); };
  const squareKeys = (e) => {
    const d = e.shiftKey ? 10 : 2;
    const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (move) { e.preventDefault(); pick({ ...hsv, s: clamp(hsv.s + move[0], 100), v: clamp(hsv.v + move[1], 100) }); }
  };
  const hueKeys = (e) => {
    const d = e.shiftKey ? 20 : 4;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); pick({ ...hsv, h: clamp(hsv.h + (e.key === 'ArrowDown' ? d : -d), 359.9) }); }
  };

  return createPortal(
    <div data-panel-child>
      <div aria-hidden className="fixed inset-0 z-60 bg-[rgb(15_17_19/0.45)] sm:hidden" />
      <div ref={box} id="colour-picker" role="dialog" aria-label="Choose your own colour" style={place} onKeyDown={(e) => cycleTab(e, box.current)}
        className="gh-fade fixed z-70 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-pop p-4 text-text shadow-pop sm:w-[30rem] pointer-coarse:sm:w-[38rem] sm:max-w-[calc(100vw-16px)]">
        <h2 className="mb-3 text-sm font-semibold">Choose your own colour</h2>
        <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col gap-2.5 sm:border-r sm:border-line sm:pr-4">
            <div role="group" aria-label="Colour swatches" className="grid grid-cols-8 gap-1.5 sm:gap-[5px]">
              {[...FIRST, ...(more ? EXTRA : [])].map((h) => <Swatch key={h} hex={cleanHex(h)} current={hex} onPick={pickHex} />)}
              {recent.map((h, i) => <Swatch key={`recent ${h}`} hex={h} label={`Recent colour ${h}`} current={hex} onPick={pickHex} className={i ? '' : 'col-start-1'} />)}
            </div>
            {recent.length > 0 && <p className="text-sm text-muted">Last row: your recent colours</p>}
            <Button size="sm" variant="secondary" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Less' : 'More'}</Button>
          </div>
          <div className="flex min-w-0 flex-col gap-2.5">
            <div className="grid grid-cols-[minmax(0,1fr)_14px] gap-2.5 pointer-coarse:grid-cols-[minmax(0,1fr)_28px]">
              <div role="slider" tabIndex={0} aria-label="Colour strength and brightness. Arrow keys move it, Shift moves further" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv.s)} aria-valuetext={hex} onKeyDown={squareKeys} {...drag(inSquare)}
                className="gh-square relative h-[150px] cursor-crosshair rounded-lg" style={{ backgroundColor: hsvToHex({ h: hsv.h, s: 100, v: 100 }) }}><span className="gh-knob size-3.5 border-2 border-white" style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%`, background: hex }} /></div>
              <div role="slider" tabIndex={0} aria-label="Hue. Up and Down keys change it" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(hsv.h)} aria-valuetext={hex} onKeyDown={hueKeys} {...drag(inHue)}
                className="gh-hue relative cursor-pointer rounded-full"><span className="gh-knob left-1/2 size-4 bg-white" style={{ top: `${(hsv.h / 360) * 100}%` }} /></div>
            </div>
            <div className="flex items-center gap-2">
              <span aria-hidden className="size-[34px] shrink-0 rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]" style={{ background: hex }} />
              <label htmlFor="colour-code" className="sr-only">Colour code</label>
              <input id="colour-code" value={code} maxLength={7} spellCheck={false} autoComplete="off" aria-invalid={(code.length === 7 && !cleanHex(code)) || undefined}
                onChange={(e) => type(e.target.value)} onBlur={() => setCode(hex)} onKeyDown={(e) => { if (e.key === 'Enter' && cleanHex(code)) { e.preventDefault(); choose(); } }}
                className="h-9 w-full min-w-0 rounded-md border border-field bg-surface px-2.5 font-mono text-sm uppercase aria-invalid:border-bad pointer-coarse:h-11 pointer-coarse:text-base" />
            </div>
            <p aria-live="polite" className={`flex gap-1.5 text-sm ${readable ? 'text-muted' : 'text-bad'}`}>{readable ? <><CircleCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />Easy to read on this background</> : <><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{hardToSee(theme)}</>}</p>
            <div role="group" aria-label="How it will look" className="grid grid-cols-3 gap-1.5 text-center text-xs font-bold *:rounded-md *:border *:border-line *:py-1">
              <span className="bg-primary text-on-primary">Button</span><span className="bg-surface text-primary">Text</span><span className="bg-primary-soft text-primary">Highlight</span>
            </div>
          </div>
        </div>
        <div className="mt-3.5 flex justify-end gap-2 border-t border-line pt-3"><Button size="sm" variant="secondary" onClick={() => onDone(null)}>Cancel</Button><Button size="sm" onClick={choose}>Choose</Button></div>
      </div>
    </div>, document.body);
}
export const hardToSee = (theme) => (theme === 'dark' ? 'Hard to see on a dark background. Try a lighter one.' : 'Hard to see on a light background. Try a darker one.');
