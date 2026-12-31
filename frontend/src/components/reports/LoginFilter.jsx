/* featureos:scheduled-reports-module@1.0.8 */
import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { Button, Checkbox, Field } from '@/components/ui';
import { ChoiceCards } from './parts';
import { plural } from './report';
import usePosted from './usePosted';

function Products({ options, value, onChange }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const shown = options.filter((p) => p.label.toLowerCase().includes(search.trim().toLowerCase()));
  const names = options.filter((p) => value.includes(p.key)).map((p) => p.label);
  const summary = !names.length ? 'None chosen, so all are included' : names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2} more` : names.join(', ');
  return (
    <div className="mt-3" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="ui-input flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-field bg-surface px-3 text-left"><span className="min-w-0 truncate">{summary}</span><ChevronDown className="size-4 shrink-0" aria-hidden /></button>
      {open && (
        <div id={id} className="mt-1 rounded-md border border-line bg-surface p-3 shadow-lg">
          <Field label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="my-1 flex flex-wrap items-center gap-2"><Button size="sm" variant="ghost" onClick={() => onChange([...new Set([...value, ...shown.map((p) => p.key)])])}>{search.trim() ? 'Select all shown' : 'Select all'}</Button><Button size="sm" variant="ghost" onClick={() => onChange([])}>Clear</Button><span role="status" className="ml-auto text-sm text-muted">{names.length} of {options.length} chosen</span></div>
          <div className="max-h-56 overflow-y-auto" tabIndex={0} role="group" aria-label="Choices">{shown.map((p) => <Checkbox key={p.key} label={p.label} hint={`${plural(p.logins90, 'login')} in the last 90 days`} checked={value.includes(p.key)} onChange={() => onChange(value.includes(p.key) ? value.filter((k) => k !== p.key) : [...value, p.key])} />)}{!shown.length && <p className="py-4 text-center text-muted">Nothing matches.</p>}</div>
        </div>
      )}
    </div>
  );
}

/** The four questions under "Login history". report is the preview payload, so the size line counts the next email. */
export default function LoginFilter({ value, onChange, login, limits, report, every, nextPeriod, error }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const [custom, setCustom] = useState(value.products.length > 0);
  const size = usePosted('/scheduled-reports/login-size', error ? null : { report }, 500);
  const unit = { daily: 'day', weekly: 'week', monthly: 'month' }[every];
  const sent = (r) => (r && r.available === false ? r.reason : undefined);
  return (
    <div className="mt-2 mb-4 ml-7 space-y-5 rounded-md max-sm:ml-0 border border-line p-4">
      <div>
        <ChoiceCards legend="Which dates?" name="login-dates" columns="" value={value.dates} onChange={(dates) => set({ dates })} options={[
          { value: 'report', label: 'Same dates as the report', text: `This is a ${every} report, so every email has only that ${unit}'s logins.${nextPeriod ? ` Next email: ${nextPeriod}.` : ''}` },
          { value: 'last30', label: 'Last 30 days', text: 'The 30 days before each email is sent.' }, { value: 'custom', label: 'Custom dates', text: 'The same dates in every email.' }]} />
        {value.dates === 'custom' && <div className="mt-3"><div className="grid gap-3 sm:grid-cols-2"><Field label="From" type="date" value={value.from ?? ''} aria-invalid={error ? true : undefined} onChange={(e) => set({ from: e.target.value || null })} /><Field label="To" type="date" value={value.to ?? ''} aria-invalid={error ? true : undefined} onChange={(e) => set({ to: e.target.value || null })} /></div>{error && <p role="alert" className="mt-1.5 text-sm text-bad">{error}</p>}</div>}
      </div>
      {login.products.length > 1 && (
        <div>
          <ChoiceCards legend="Which products?" name="login-products" value={custom ? 'custom' : 'all'} onChange={(v) => { setCustom(v === 'custom'); if (v === 'all') set({ products: [] }); }} options={[{ value: 'all', label: 'All products' }, { value: 'custom', label: 'Custom products' }]} />
          {custom && <Products options={login.products} value={value.products} onChange={(products) => set({ products })} />}
        </div>
      )}
      <ChoiceCards legend="Which logins?" name="login-results" columns="" value={value.results} onChange={(results) => set({ results })} options={[
        { value: 'success', label: 'Successful only', text: 'When people really signed in.', disabled: sent(login.results?.success) }, { value: 'failed', label: 'Failed only', text: 'Wrong password, blocked account and so on.', disabled: sent(login.results?.failed) }, { value: 'both', label: 'Both', text: 'Every attempt, with a Result column.', disabled: sent(login.results?.failed) }]} />
      <fieldset>
        <legend className="ui-legend text-sm font-semibold">Extra columns</legend>
        <p className="text-sm text-muted">These add columns. They never change which logins are listed.</p>
        {login.extras.map((x) => <Checkbox key={x.key} label={x.label} hint={x.reason} disabled={!x.available} checked={value.extras.includes(x.key)} onChange={(e) => set({ extras: e.target.checked ? [...value.extras, x.key] : value.extras.filter((k) => k !== x.key) })} />)}
        {login.placeNote && <p className="text-sm text-muted">{login.placeNote}</p>}
      </fieldset>
      <p role="status" className={`rounded-md p-3 text-sm ${size.data?.capped ? 'bg-warn-soft text-warn' : 'bg-sunken'}`}>
        {size.error ? <>The number of logins could not be counted: {size.error.message} <Button size="sm" variant="ghost" onClick={size.retry}>Try again</Button></> : size.data ? <>{size.data.sentence}{size.data.capped && ` The sheet lists the first ${limits.loginRows.toLocaleString('en-IN')}. Choose shorter dates or fewer people to see them all.`}</> : 'Counting the logins in the next email…'}
      </p>
    </div>
  );
}
