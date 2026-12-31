/* featureos:scheduled-reports-module@1.0.8 */
import { Button, Field, Skeleton } from '@/components/ui';
import { DAYS, WEEK } from './report';
import { ChoiceRow, zoned } from './parts';

const EVERY = [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }];
const TIMES = [['09:00', '9:00 AM'], ['13:00', '1:00 PM'], ['18:00', '6:00 PM']];
const COVERS = { daily: 'Each email covers the day before it is sent.', weekly: 'Each email covers the 7 days before the send day.', monthly: 'Each email covers the whole month before it is sent.' };

/** Step 3. The next three dates come from the server, so they are the dates the job will use. */
export default function When({ value, onChange, preview, cadenceNote, errors }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const every = (next) => set({ every: next, days: next === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : next === 'weekly' ? [value.days.length === 1 ? value.days[0] : 1] : value.days });
  const late = value.dayOfMonth !== 'last' && value.dayOfMonth > 28;
  const { data, error, retry } = preview;
  return (
    <div className="space-y-6">
      <div>
        <ChoiceRow legend="How often" name="every" options={EVERY} value={value.every} onChange={every} />
        <p className="mt-1.5 text-sm text-muted">{COVERS[value.every]}</p>
        {cadenceNote && <p role="status" className="mt-2 rounded-md bg-primary-soft p-2.5 text-sm text-primary">{cadenceNote}</p>}
      </div>
      {value.every === 'weekly' && <ChoiceRow legend="Which day" name="day" options={WEEK.map((d) => ({ value: d, label: DAYS[d].slice(0, 3), full: DAYS[d] }))} value={value.days[0]} onChange={(d) => set({ days: [d] })} error={errors.days} />}
      {value.every === 'daily' && <ChoiceRow multiple legend="Which days" name="days" options={WEEK.map((d) => ({ value: d, label: DAYS[d].slice(0, 3), full: DAYS[d] }))} value={value.days} onChange={(days) => set({ days: [...days].sort() })} error={errors.days} />}
      {value.every === 'monthly' && (
        <Field label="Day of the month" as="select" className="max-w-56" value={String(value.dayOfMonth)} onChange={(e) => set({ dayOfMonth: e.target.value === 'last' ? 'last' : Number(e.target.value) })}
          options={[...Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })), { value: 'last', label: 'Last day of the month' }]}
          hint={late ? `Months without a day ${value.dayOfMonth} send on their last day instead.` : undefined} />
      )}
      <div>
        <Field label="Time" type="time" className="max-w-44" value={value.time} onChange={(e) => set({ time: e.target.value })} error={errors.time} hint={`Time zone: ${value.timezone}`} />
        <div className="mt-2 flex flex-wrap gap-2">{TIMES.map(([time, label]) => <Button key={time} size="sm" variant="secondary" aria-pressed={value.time === time} className="aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary pointer-coarse:min-h-11" onClick={() => set({ time })}>{label}</Button>)}</div>
      </div>
      <section aria-label="Next 3 emails" aria-live="polite">
        <h3 className="ui-label mb-2 text-sm font-semibold">Next 3 emails</h3>
        {errors.days || errors.time ? <p className="text-sm text-muted">Choose the day and time to see the dates.</p>
          : error ? <p className="text-sm text-bad">The dates could not be worked out: {error.message} <Button size="sm" variant="ghost" onClick={retry}>Try again</Button></p>
            : !data ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
              : <ol className="divide-y divide-line rounded-md border border-line">{data.nextRuns.map((at) => <li key={at} className="px-3 py-2.5 tabular-nums">{zoned(at, value.timezone)}</li>)}</ol>}
      </section>
    </div>
  );
}
