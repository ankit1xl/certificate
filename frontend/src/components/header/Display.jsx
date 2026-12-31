// featureos:global-header@1.0.0
import { Moon, Plus, SlidersHorizontal, Sun } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useSite } from '@/context/SiteContext';
import { useToast } from '@/context/ToastContext';
import ColourPicker, { hardToSee } from './ColourPicker';
import Popover, { linkClass, PanelFoot, PanelHead, ripple } from './Popover';

const { PRESETS, DEFAULTS, PAGE, accentKey, accentOf, cleanHex, contrast } = window.certDisplay;
const SIZES = [['s', 'Small', 'text-[11px]'], ['m', 'Medium', 'text-[14px]'], ['l', 'Large', 'text-[17px]']];
const SPACINGS = [['compact', 'Compact', 'gap-[2px]'], ['default', 'Default', 'gap-1'], ['roomy', 'Roomy', 'gap-[7px]']];
const labelOf = (list, key) => list.find(([k]) => k === key)[1];

function Setting({ name, value, children }) {
  const id = useId();
  return <div role="group" aria-labelledby={id}><p className="mb-1.5 flex items-baseline justify-between"><b id={id} className="text-sm font-semibold">{name}</b><span className="font-mono text-xs text-muted">{value}</span></p>{children}</div>;
}
const card = (on) => `rounded-xl border transition-[border-color,box-shadow] ${on ? 'border-primary font-semibold text-primary shadow-[0_0_0_3px_var(--acc-soft)]' : 'border-field text-muted hover:border-primary-line'}`;

/** A small screen drawn in that theme, whichever theme is on now. */
function Miniature({ theme }) {
  const dark = theme === 'dark';
  return (
    <span aria-hidden className="flex h-[42px] flex-col gap-1 rounded-md border p-1.5 *:block *:h-[5px] *:rounded-full" style={{ background: dark ? '#11181f' : '#f4f6f8', borderColor: dark ? '#33414e' : '#d5dce3' }}>
      <span className="!flex !h-[7px] items-center gap-1"><i className="size-[7px] rounded-full bg-primary" /><i className="h-[5px] w-[26px] rounded-full" style={{ background: `color-mix(in srgb, var(--acc) ${dark ? '70%, #000' : '45%, #fff'})` }} /></span>
      <span style={{ background: dark ? '#4a5967' : '#b9c4ce' }} /><span className="w-[70%]" style={{ background: dark ? '#4a5967' : '#b9c4ce' }} />
    </span>
  );
}

function DisplayPanel({ anchor, onClose }) {
  const { display, setDisplay } = useSite();
  const toast = useToast();
  const panel = useRef(null);
  const custom = useRef(null);
  const [picking, setPicking] = useState(false);
  const before = useRef(null); // the accent to put back if the picker is cancelled
  const { theme, size, density } = display;
  const accent = accentKey(display); // the preset in use, also when nobody chose one
  const isCustom = accent === 'custom';
  const colour = accentOf(display);

  const restore = () => { if (before.current) { setDisplay(before.current); before.current = null; } };
  const leave = useRef(restore);
  useEffect(() => { leave.current = restore; });
  useEffect(() => () => leave.current(), []); // the panel can close under the picker

  const openPicker = () => { if (!picking) { before.current = { accent: display.accent, custom: display.custom }; setPicking(true); } };
  const finish = (hex) => {
    if (hex) { before.current = null; setDisplay({ accent: 'custom', custom: hex }); toast.success('Custom colour saved'); } else restore();
    setPicking(false);
    custom.current?.focus({ preventScroll: true });
  };
  const choose = (changes) => { before.current = null; setPicking(false); setDisplay(changes); };
  const arrows = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll('[role=radio]')];
    const next = (all.indexOf(e.target) + step + all.length) % all.length;
    all[next].focus();
    if (PRESETS[next]) choose({ accent: PRESETS[next].key }); // the custom swatch waits for Enter
  };
  return (
    <Popover id="display-panel" anchor={anchor} label="Display settings" width={332} onClose={onClose}>
      <div ref={panel} className="flex flex-col">
        <PanelHead title="Display" text="Saved on this device" />
        <div className="gh-steps flex flex-col gap-(--gap-m) px-(--pad-panel) pb-(--pad-panel)">
          <Setting name="Theme" value={theme}>
            <div className="grid grid-cols-2 gap-(--gap-s)">{[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([key, label, Icon]) => (
              <button key={key} type="button" aria-pressed={theme === key} onClick={() => setDisplay({ theme: key })} className={`flex flex-col gap-1.5 p-1.5 text-left text-sm ${card(theme === key)}`}><Miniature theme={key} /><span className="flex items-center gap-1.5 px-0.5 pb-0.5"><Icon className="size-4" aria-hidden />{label}</span></button>
            ))}</div>
          </Setting>
          <div>
            <p className="mb-1.5 flex items-baseline justify-between"><b className="text-sm font-semibold">Accent colour</b><span className="font-mono text-xs text-muted">{PRESETS.length + 1} options</span></p>
            <div role="radiogroup" aria-label="Accent colour" onKeyDown={arrows} className="flex flex-wrap gap-2 pointer-coarse:gap-x-3 pointer-coarse:gap-y-4 pointer-coarse:py-2">
              {PRESETS.map((p) => <button key={p.key} type="button" role="radio" aria-checked={accent === p.key} aria-label={p.name} title={p.name} tabIndex={accent === p.key ? 0 : -1} onClick={() => choose({ accent: p.key })} className="gh-swatch" style={{ '--sw': p[theme] }} />)}
              <button ref={custom} type="button" role="radio" aria-checked={isCustom} aria-label="Custom colour" title="Custom colour" aria-haspopup="dialog" tabIndex={isCustom ? 0 : -1} onClick={openPicker} className={`gh-swatch grid place-items-center ${isCustom ? '' : 'rainbow'}`} style={{ '--sw': display.custom ?? 'var(--field)' }}>
                {!isCustom && <Plus className="size-3 text-white drop-shadow-[0_0_2px_rgb(0_0_0/0.6)]" aria-hidden />}
              </button>
            </div>
            <p className="mt-1.5 flex min-h-7 items-center gap-1 text-sm text-muted">Selected: <b className="font-semibold text-text">{isCustom ? `Custom ${colour}` : PRESETS.find((p) => p.key === accent).name}</b>{isCustom && <button type="button" className={`${linkClass} ml-auto`} onClick={openPicker}>Change</button>}</p>
            {isCustom && contrast(colour, PAGE[theme]) < 3 && <p className="text-sm text-bad">{hardToSee(theme)}</p>}
          </div>
          <Setting name="Text size" value={labelOf(SIZES, size)}>
            <div className="grid grid-cols-3 items-end gap-[3px] rounded-xl bg-sunken p-1 shadow-[inset_0_0_0_1px_var(--line)]">{SIZES.map(([key, label, cls]) => (
              <button key={key} type="button" aria-label={label} title={label} aria-pressed={size === key} onClick={() => setDisplay({ size: key })} className={`flex min-h-10 flex-col items-center justify-end gap-px rounded-lg py-1.5 ${size === key ? 'bg-(--raised) text-primary shadow-sm' : 'text-muted hover:text-text'}`}><span className={`leading-none font-semibold ${cls}`}>Aa</span><span className="font-mono text-[10px] leading-tight">{key.toUpperCase()}</span></button>
            ))}</div>
          </Setting>
          <Setting name="Spacing" value={labelOf(SPACINGS, density)}>
            <div className="grid grid-cols-3 gap-(--gap-s)">{SPACINGS.map(([key, label, gap]) => (
              <button key={key} type="button" aria-pressed={density === key} onClick={() => setDisplay({ density: key })} className={`flex min-h-11 flex-col items-center justify-end gap-1.5 px-1 pt-2 pb-1.5 text-sm ${card(density === key)}`}><span aria-hidden className={`flex w-[26px] flex-col *:h-[3px] *:rounded-sm *:bg-current ${gap} ${density === key ? '' : 'opacity-55'}`}><i /><i /><i /></span>{label}</button>
            ))}</div>
          </Setting>
        </div>
      </div>
      <PanelFoot text="Only you see these choices"><button type="button" className={linkClass} onClick={() => choose({ ...DEFAULTS, custom: display.custom })}>Reset to default</button></PanelFoot>
      {picking && <ColourPicker start={cleanHex(colour)} theme={theme} anchor={custom} beside={panel} onChange={(hex) => setDisplay({ accent: 'custom', custom: hex }, { keep: false })} onDone={finish} />}
    </Popover>
  );
}

/** Sliders button and its panel. The parent decides which panel is open. */
export function DisplayButton({ open, onToggle, onClose, className = '' }) {
  const button = useRef(null);
  const close = (back) => { onClose(); if (back) button.current?.focus(); };
  return (
    <>
      <button ref={button} type="button" aria-label="Display settings" data-tip="Display settings" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'display-panel' : undefined} onPointerDown={ripple} onClick={() => (open ? close(true) : onToggle())} className={`gh-btn gh-display ${className}`}><SlidersHorizontal aria-hidden /></button>
      {open && <DisplayPanel anchor={button} onClose={close} />}
    </>
  );
}
