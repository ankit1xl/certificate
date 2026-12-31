/* featureos:scheduled-reports-module@1.0.8 */
import { Lock } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui';
import About from './About';
import Explain from './Explain';
import LoginFilter from './LoginFilter';
import { ChoiceCards, PersonalTag } from './parts';

function Option({ label, description, info, checked, disabled, reason, onChange, personal, children }) {
  const id = useId();
  return (
    <li className="border-t border-line first:border-0">
      <div className="flex flex-wrap items-start gap-x-2 py-1">
        <label className={`flex min-h-11 min-w-52 flex-1 items-start gap-3 py-2 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-labelledby={`${id}-name`} aria-describedby={id} />
          <span className="min-w-0"><span id={`${id}-name`} className="font-semibold">{label}</span>{personal && <span className="ml-2"><PersonalTag /></span>}<span id={id} className="block text-sm text-muted">{description}{reason && <strong className="mt-0.5 block text-text">{reason}</strong>}</span></span>
        </label>
        {info && <span className="pt-2"><Explain about={label} lines={info} /></span>}
        {checked && !disabled && children?.inline}
      </div>
      {checked && !disabled && children?.below}
    </li>
  );
}

/** Step 1: who the report is about, what it shows, and which extra Excel sheets it adds. */
export default function Content({ report, set, options, names, onNames, errors, onMode, modeNote, payload, nextPeriod }) {
  const { mode } = report.about;
  const tick = (keys, on) => set({ sections: on ? [...new Set([...report.sections, ...keys])] : report.sections.filter((k) => !keys.includes(k)) });
  const open = (g) => (g.locked ? [] : g.sections.filter((s) => s.modes.includes(mode)).map((s) => s.key));
  const groups = options.groups.filter((g) => g.kind === 'parts');
  const sheets = options.groups.filter((g) => g.kind === 'sheets').flatMap((g) => g.sections.map((s) => ({ ...s, locked: g.locked, lockReason: g.lockReason })));
  const all = groups.flatMap(open);
  const count = (keys) => keys.filter((k) => report.sections.includes(k)).length;
  const info = (s) => [['Where it comes from', s.source], ['One row is', s.rowIs]];
  const words = (s) => (mode === 'chosen' && s.chosenDescription) || s.description;
  const chosenOnly = mode === 'chosen' ? undefined : `Only in a report about ${options.modes.chosen.label.toLowerCase()}. Change question A to use it.`;
  return (
    <div className="space-y-8">
      <section id="field-about" tabIndex={-1} className="scroll-mt-24">
        <h3 className="mb-2 font-semibold">A. Who is this report about?</h3>
        <ChoiceCards legend={<span className="sr-only">Who is this report about?</span>} name="mode" value={mode} onChange={onMode} options={['all', 'chosen'].map((v) => ({ value: v, label: options.modes[v].label, text: options.modes[v].description }))} />
        {modeNote && <p role="status" className="mt-3 rounded-md bg-primary-soft p-3 text-sm text-primary">{modeNote}</p>}
        {mode === 'chosen' && <About about={report.about} onChange={(about) => set({ about })} options={options} names={names} onNames={onNames} error={errors.about} />}
      </section>

      <section id="field-sections" tabIndex={-1} className="scroll-mt-24">
        <div className="flex flex-wrap items-center gap-x-3"><h3 className="font-semibold">B. What should it show?</h3><span className="text-sm text-muted">{count(all)} of {all.length} parts chosen</span>
          <span className="ml-auto flex"><Button size="sm" variant="ghost" onClick={() => tick(all, true)}>Tick all</Button><Button size="sm" variant="ghost" onClick={() => tick(all, false)}>Untick all</Button></span></div>
        {errors.sections && <p className="mt-1 rounded-md bg-bad-soft p-3 text-sm text-bad">{errors.sections}</p>}
        <div className="mt-3 space-y-4">
          {groups.map((g) => {
            const keys = open(g);
            return (
              <div key={g.key} role="group" aria-label={g.label} className="rounded-md border border-line">
                <div className="ui-group-head flex flex-wrap items-center gap-x-3 border-b border-line bg-sunken px-3 py-1"><h4 className="font-semibold">{g.label}</h4><span className="text-sm text-muted">{count(keys)} of {g.sections.length} ticked</span>
                  {keys.length > 1 && <Button size="sm" variant="ghost" className="ml-auto" aria-label={`${count(keys) === keys.length ? 'Untick' : 'Tick'} all in ${g.label}`} onClick={() => tick(keys, count(keys) !== keys.length)}>{count(keys) === keys.length ? 'Untick all' : 'Tick all'}</Button>}</div>
                {g.locked && <p className="flex gap-2 px-3 pt-2 text-sm"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden />{g.lockReason ?? 'Your role cannot use these parts.'}</p>}
                <ul className="px-3">
                  {g.sections.map((s) => {
                    const off = !s.modes.includes(mode);
                    return (
                      <Option key={s.key} label={s.label} personal={s.personal} description={words(s)} info={info(s)} checked={report.sections.includes(s.key) && !off} disabled={g.locked || off} reason={off ? s.unavailableReason : undefined} onChange={(on) => tick([s.key], on)}>
                        {{ inline: <select aria-label={`How many rows for ${s.label}`} value={report.rowLimits[s.key] ?? 25} onChange={(e) => set({ rowLimits: { ...report.rowLimits, [s.key]: Number(e.target.value) } })} className="my-1 h-10 rounded-md border border-field bg-surface px-2 text-sm pointer-coarse:h-11">{options.limits.rowLimits.map((n) => <option key={n} value={n}>Table rows: up to {n}</option>)}</select> }}
                      </Option>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section id="field-loginDates" tabIndex={-1} className="scroll-mt-24">
        <h3 className="font-semibold">C. Extra Excel sheets <span className="font-normal text-muted">(optional)</span></h3>
        <p className="text-sm text-muted">Each one adds a sheet to the Excel file only. The PDF does not change.</p>
        <ul className="mt-2 rounded-md border border-line px-3">
          {sheets.map((s) => <Option key={s.key} label={s.label} personal={s.personal} description={words(s)} info={info(s)} checked={report.sections.includes(s.key) && mode === 'chosen'} disabled={s.locked || !s.modes.includes(mode)} reason={s.locked ? s.lockReason : !s.modes.includes(mode) ? s.unavailableReason ?? chosenOnly : undefined} onChange={(on) => tick([s.key], on)} />)}
          <Option label="Login history" personal description="Every login of each person: which day, what time and whether it worked, with a total under each person." checked={Boolean(report.loginHistory)} disabled={mode !== 'chosen' || !options.login.canUse} reason={mode !== 'chosen' ? chosenOnly : options.login.canUse ? undefined : options.login.reason}
            onChange={(on) => set({ loginHistory: on ? { dates: 'report', from: null, to: null, products: [], results: 'success', extras: [] } : null })}>
            {{ below: <LoginFilter value={report.loginHistory} onChange={(loginHistory) => set({ loginHistory })} login={options.login} limits={options.limits} report={payload} every={report.schedule.every} nextPeriod={nextPeriod} error={errors.loginDates} /> }}
          </Option>
        </ul>
      </section>
    </div>
  );
}
