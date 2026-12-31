/* featureos:scheduled-reports-module@1.0.8 */
import { Badge } from '@/components/ui';

/** Documents keep their own light paper colours in both themes: the workbook, and the shared page two people may be talking about. */
export const PAPER = {
  '--bg': '#f4f6f8', '--surface': '#ffffff', '--sunken': '#f0f3f6', '--line': '#d5dce3', '--field': '#8593a1', '--text': '#1b2733', '--muted': '#52616f',
  '--primary': '#1d4e89', '--acc-ink': '#1d4e89', '--acc-line': '#b5c6da', '--pop': '#ffffff', '--on-bad': '#ffffff', '--primary-hover': '#163e6e', '--primary-soft': '#e4edf7', '--on-primary': '#ffffff', '--good': '#17633a', '--good-soft': '#e0f2e7',
  '--warn': '#85500a', '--warn-soft': '#fbefd9', '--bad': '#a92525', '--bad-soft': '#fbe6e5', colorScheme: 'light',
};
export const zoned = (at, timeZone) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, ...(timeZone ? { timeZone } : {}) }).format(new Date(at)).replace(/ (am|pm)$/, (m) => m.toUpperCase());

/** Joined buttons backed by real radios or tick boxes, so arrow keys and screen readers work as usual. */
export function ChoiceRow({ legend, name, options, value, onChange, multiple, error }) {
  const on = (v) => (multiple ? value.includes(v) : value === v);
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="ui-legend mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} title={o.full} className="relative inline-flex min-h-11 cursor-pointer items-center rounded-md border border-field bg-surface px-4 font-semibold hover:bg-sunken has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
            <input type={multiple ? 'checkbox' : 'radio'} name={`report-${name}`} aria-label={o.full} className="absolute inset-0 cursor-pointer opacity-0" checked={on(o.value)}
              onChange={() => onChange(multiple ? (on(o.value) ? value.filter((v) => v !== o.value) : [...value, o.value]) : o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p id={`${name}-error`} className="mt-1.5 text-sm text-bad">{error}</p>}
    </fieldset>
  );
}

/** Large radio cards, each with one plain line of explanation. */
export function ChoiceCards({ legend, name, options, value, onChange, columns = 'sm:grid-cols-2' }) {
  return (
    <fieldset>
      <legend className="ui-legend mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className={`grid gap-3 ${columns}`}>
        {options.map((o) => (
          <label key={o.value} className={`flex items-start gap-3 rounded-md border border-field p-3 has-checked:border-primary has-checked:bg-primary-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary ${o.disabled ? 'cursor-not-allowed bg-sunken' : 'cursor-pointer hover:bg-sunken'}`}>
            <input type="radio" name={`report-${name}`} className="mt-1 size-4 shrink-0 accent-primary" checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            <span className="min-w-0"><span className="block font-semibold">{o.label}</span>{o.text && <span className="block text-sm text-muted">{o.text}</span>}{o.disabled && <span className="block text-sm font-semibold">{o.disabled}</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export const PersonalTag = () => <Badge tone="warn">names and emails</Badge>;
