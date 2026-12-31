import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button, Checkbox, Field } from '@/components/ui';
import { heightOf, moved, NAMES, PAGE, resized, toMm, toPoints } from './design';

/** A number that is used when it is finished, so half-typed values never move anything. */
function Measure({ label, value, onDone, ...rest }) {
  const [text, setText] = useState(null);
  const done = () => { const v = Number.parseFloat(String(text ?? '').replace(',', '.')); if (text !== null && Number.isFinite(v)) onDone(v); setText(null); };
  return <Field label={label} type="number" inputMode="decimal" {...rest} value={text ?? value} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } }} />;
}
const Toggle = ({ label, icon: Icon, on, onClick }) => <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} className="cert-toggle"><Icon className="size-4" aria-hidden /></button>;

/** Everything that can be changed on the chosen element, also without a mouse. */
export default function ElementPanel({ keys, selected, onSelect, elements, changed, required, qrMin, onChange, onReset }) {
  const e = elements[selected];
  const set = (values) => onChange(selected, values);
  const text = e.kind === 'text';
  return (
    <div className="space-y-4">
      <Field label="Part of the certificate" as="select" value={selected} onChange={(x) => onSelect(x.target.value)} options={keys.map((k) => ({ value: k, label: `${NAMES[k]}${elements[k].hidden ? ' (hidden)' : ''}` }))} />
      {required.includes(selected) ? <p className="text-sm text-muted">This part is needed to check a certificate, so it is always shown.</p> : <Checkbox label="Show on the certificate" checked={!e.hidden} onChange={(x) => set({ hidden: !x.target.checked })} />}
      {!e.hidden && <>
        <div className="grid grid-cols-3 gap-3">
          <Measure label="From left" step="1" value={toMm(e.x)} onDone={(v) => set(moved(e, toPoints(v), e.y, false))} />
          <Measure label="From top" step="1" value={toMm(e.y)} onDone={(v) => set(moved(e, e.x, toPoints(v), false))} />
          <Measure label="Width" step="1" value={toMm(e.w)} onDone={(v) => set(resized(e, toPoints(v), selected === 'qr' ? qrMin : 20))} />
        </div>
        <p className="text-sm text-muted">In millimetres. The page is 297 by 210.</p>
        <Button size="sm" variant="secondary" icon={AlignCenter} onClick={() => set({ x: (PAGE.W - e.w) / 2 })}>Centre on the page</Button>
        {(text || e.kind === 'line') && <div className="grid grid-cols-2 gap-3">
          <Measure label={text ? 'Text size' : 'Thickness'} step={text ? 1 : 0.5} value={e.size} onDone={(v) => { const size = Math.min(80, Math.max(text ? 5 : 0.5, v)); set({ size, ...moved({ ...e, size }, e.x, e.y, false) }); }} />
          <Field label="Colour" type="color" value={e.color} onChange={(x) => set({ color: x.target.value })} />
        </div>}
        {text && <>
          <Field label="Lettering" as="select" value={e.font} onChange={(x) => set({ font: x.target.value })} options={[{ value: 'serif', label: 'Classic (serif)' }, { value: 'sans', label: 'Plain (sans serif)' }]} />
          <div role="group" aria-label="Text style" className="flex flex-wrap gap-1.5">
            <Toggle label="Bold" icon={Bold} on={e.bold} onClick={() => set({ bold: !e.bold })} /><Toggle label="Italic" icon={Italic} on={e.italic} onClick={() => set({ italic: !e.italic })} />
            {[['left', AlignLeft, 'Align left'], ['center', AlignCenter, 'Align in the middle'], ['right', AlignRight, 'Align right']].map(([align, icon, label]) => <Toggle key={align} label={label} icon={icon} on={e.align === align} onClick={() => set({ align })} />)}
          </div>
        </>}
        {heightOf(e) + e.y > PAGE.H && <p role="alert" className="text-sm text-bad">This part reaches over the bottom of the page.</p>}
      </>}
      {changed && <Button size="sm" variant="ghost" icon={RotateCcw} onClick={onReset}>Standard place and style</Button>}
    </div>
  );
}
