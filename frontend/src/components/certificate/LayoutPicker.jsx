import { ImageIcon } from 'lucide-react';
import { LAYOUTS } from './design';

const ART = {
  classic: (p, a) => <><path d="M4 4h76v52H4Z" fill="none" stroke={p} strokeWidth="2.5" /><path d="M8 8h68v44H8Z" fill="none" stroke={a} /></>,
  modern: (p, a) => <><path d="M0 0h22L0 22ZM84 60H62l22-22Z" fill={p} /><path d="M22 0h4L0 26v-4ZM62 60h-4l26-26v4Z" fill={a} /></>,
  ornate: (p, a) => <><path d="M3 3h78v54H3Z" fill="none" stroke={p} strokeWidth="4" /><path d="M9 9h66v42H9Z" fill="none" stroke={a} strokeWidth="2.5" strokeDasharray="1.5 1.5" /></>,
  slim: (p, a) => <><path d="M5 5h74v50H5Z" fill="none" stroke={p} /><path d="M34 5h16M34 55h16" stroke={a} strokeWidth="2.5" /></>,
  band: (p, a) => <><path d="M0 0h8v60H0ZM81 0h3v60h-3Z" fill={p} /><path d="M8 0h2v60H8Z" fill={a} /></>,
  hills: (p, a) => <><path d="M0 60v-7c20-10 34 4 52-1s22-7 32-3v11Z" fill={a} opacity="0.5" /><path d="M0 60v-3c22 3 32-6 50-2s24-2 34 0v5ZM0 0h84v2.5H0Z" fill={p} /></>,
};
/** The frame of the page, as small pictures in the chosen colours. */
export default function LayoutPicker({ value, onChange, primary, accent, paper }) {
  return (
    <div role="radiogroup" aria-label="Design" className="grid grid-cols-4 gap-2">
      {Object.entries(LAYOUTS).map(([key, label]) => (
        <label key={key} className="cert-layout">
          <input type="radio" name="layout" value={key} checked={value === key} onChange={() => onChange(key)} className="sr-only" />
          <svg viewBox="0 0 84 60" aria-hidden style={{ background: paper }}>{key === 'own' ? <ImageIcon x="30" y="18" width="24" height="24" color={primary} /> : ART[key]?.(primary, accent)}</svg>
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}
