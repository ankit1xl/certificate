/* featureos:scheduled-reports-module@1.0.8 */
import { CircleAlert, CircleCheck, History as HistoryIcon, Lock, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Boundary, { useBase } from '@/components/reports/Boundary';
import Content from '@/components/reports/Content';
import Delivery from '@/components/reports/Delivery';
import { TestDialog } from '@/components/reports/Dialogs';
import Preview from '@/components/reports/Preview';
import Recipients from '@/components/reports/Recipients';
import { emptyReport, FIELD_STEP, followCadence, plural, problemsOf, same, scheduleLabel, sentence, STEPS, ticked, toPayload } from '@/components/reports/report';
import useLeaveGuard from '@/components/reports/useLeaveGuard';
import usePosted from '@/components/reports/usePosted';
import When from '@/components/reports/When';
import { Button, Loaded, PageHeader } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';

const API = '/scheduled-reports';

function hintFor(step, zone) {
  return ['Answer three questions: who the report is about, what it shows, and which extra Excel sheets it adds.',
    'Choose who receives this report by email. You can type any address.', `Choose how often it goes out and when. All times are ${zone} time.`,
    'Name the report, write the subject people see, and choose the files.'][step];
}

function Editor({ saved, start, options, base }) {
  const { user } = useAuth();
  const toast = useToast();
  const isNew = !saved;
  const original = useMemo(() => toPayload(saved ?? emptyReport(options.timezone)), [saved, options]);
  const [report, setReport] = useState(() => (start ? toPayload(start) : original));
  const [names, setNames] = useState(() => (saved ?? start)?.partnerNames ?? []);
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(() => new Set());
  const [serverErrors, setServerErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [view, setView] = useState('form');
  const [notes, setNotes] = useState({});
  const parked = useRef({ sections: [], loginHistory: null });
  const summary = useRef(null);
  const heading = useRef(null);
  const [goTo, setGoTo] = useState(null);

  const payload = useMemo(() => toPayload(report), [report]);
  const dirty = !same(payload, toPayload(original));
  const guard = useLeaveGuard(dirty);
  const problems = problemsOf(report, options);
  // Until a step has been visited and left, its gaps are "to do", not mistakes.
  const errors = { ...Object.fromEntries(problems.filter((p) => seen.has(p.step)).map((p) => [p.field, p.message])), ...serverErrors };
  const live = problems.find((p) => p.field === 'loginDates');
  if (live && report.loginHistory?.from && report.loginHistory?.to) errors.loginDates = live.message;

  const set = (patch) => {
    setReport((r) => {
      const next = { ...r, ...patch };
      if (patch.sections || 'loginHistory' in patch) {
        const { parts, sheets } = ticked(next, options);
        if (!parts.length && (sheets.length || next.loginHistory) && next.formats.pdf) {
          next.formats = { pdf: false, xlsx: true };
          setNotes((n) => ({ ...n, format: 'Only Excel sheets are ticked, so this report sends the Excel file only. Tick a part to get a PDF back.' }));
        } else if (parts.length && !ticked(r, options).parts.length && notes.format) {
          next.formats = { ...next.formats, pdf: true };
          setNotes((n) => ({ ...n, format: null }));
        }
      }
      return next;
    });
    setServerErrors({});
    setFailure(null);
  };

  const changeMode = (mode) => {
    if (mode === report.about.mode) return;
    const sections = options.groups.flatMap((g) => g.sections);
    const fits = (k) => sections.find((s) => s.key === k)?.modes.includes(mode);
    const out = report.sections.filter((k) => !fits(k));
    const back = parked.current.sections.filter((k) => fits(k) && !report.sections.includes(k));
    const login = mode === 'chosen' ? report.loginHistory ?? parked.current.loginHistory : null;
    const lostLogin = mode === 'all' && report.loginHistory;
    const label = (k) => sections.find((s) => s.key === k)?.label ?? k;
    const removed = [...out.map(label), ...(lostLogin ? ['Login history'] : [])];
    const returned = [...back.map(label), ...(login && !report.loginHistory ? ['Login history'] : [])];
    parked.current = { sections: out, loginHistory: lostLogin ? report.loginHistory : null };
    set({ about: { ...report.about, mode }, sections: [...report.sections.filter(fits), ...back], loginHistory: login });
    setNotes((n) => ({ ...n, mode: [removed.length && `Taken out, because this kind of report cannot show it: ${removed.join(', ')}. Change back and it returns.`, returned.length && `Put back: ${returned.join(', ')}.`].filter(Boolean).join(' ') }));
  };
  const changeSchedule = (schedule) => {
    const patch = { schedule };
    if (schedule.every !== report.schedule.every) {
      patch.name = followCadence(report.name, schedule.every);
      patch.subject = followCadence(report.subject, schedule.every);
      const word = schedule.every[0].toUpperCase() + schedule.every.slice(1);
      setNotes((n) => ({ ...n, cadence: patch.name !== report.name || patch.subject !== report.subject ? `Changed to "${word}" in the name and subject to match the schedule.` : null }));
    }
    set(patch);
  };

  // Gaps in the form must never blank the preview, so they are filled for the preview only.
  const has = (field) => problems.some((p) => p.field === field);
  const schedule = { ...payload.schedule, days: payload.schedule.days.length ? payload.schedule.days : [1], time: has('time') ? '09:00' : payload.schedule.time };
  const about = has('about') ? { mode: 'all', partners: [], people: [] } : payload.about;
  const preview = {
    ...payload, about, schedule, name: payload.name || 'Your report', recipients: payload.recipients.length ? payload.recipients : [options.me.email],
    sections: about === payload.about ? payload.sections : payload.sections.filter((k) => options.groups.some((g) => g.sections.some((s) => s.key === k && s.modes.includes('all')))),
    loginHistory: about === payload.about && payload.loginHistory ? { ...payload.loginHistory, ...(has('loginDates') ? { dates: 'report', from: null, to: null } : {}) } : null,
    formats: has('formats') ? { pdf: ticked(report, options).parts.length > 0, xlsx: true } : payload.formats,
  };
  const timing = usePosted(`${API}/schedule`, { schedule, name: preview.name, subject: preview.subject, about }, 300);

  const show = (field, at) => { setView('form'); setTesting(false); setStep(at); setSeen((s) => new Set(s).add(at)); setGoTo({ field }); };
  useEffect(() => {
    if (!goTo) return;
    const box = goTo.field && document.getElementById(`field-${goTo.field}`);
    const target = box ? (box.querySelector('input, textarea, select') ?? box) : heading.current;
    target?.focus({ preventScroll: true });
    (box || heading.current)?.scrollIntoView({ block: 'center' });
  }, [goTo]);
  const move = (to) => { setSeen((s) => new Set(s).add(step)); setStep(to); setGoTo({}); };

  const save = async () => {
    setSeen(new Set([0, 1, 2, 3]));
    if (problems.length) {
      setFailure({ list: problems });
      const p = problems[0];
      setView('form');
      setStep(p.step);
      setTimeout(() => summary.current?.focus(), 0);
      return;
    }
    setSaving(true);
    setFailure(null);
    try {
      if (isNew) await api.post(API, { ...payload, state: 'on' }); else await api.put(`${API}/${saved._id}`, payload);
      toast.success(isNew ? `"${payload.name}" is saved and turned on.` : `"${payload.name}" is saved.`);
      guard.exit(base, { replace: isNew });
    } catch (error) {
      const found = Object.entries(error.details ?? {}).filter(([k]) => FIELD_STEP[k]).map(([k, message]) => ({ step: FIELD_STEP[k][0], field: FIELD_STEP[k][1], message }));
      setServerErrors(Object.fromEntries(found.map((f) => [f.field, f.message])));
      setFailure({ list: found, message: found.length ? null : error.message });
      if (found.length) setStep(found[0].step);
      setSaving(false);
      setTimeout(() => summary.current?.focus(), 0);
    }
  };

  const personal = ticked(report, options).sheets.concat(ticked(report, options).parts).some((s) => s.personal) || Boolean(report.loginHistory);
  const others = report.recipients.filter((a) => a !== options.me.email.toLowerCase()).length;
  const state = (i) => (problems.some((p) => p.step === i) ? (seen.has(i) ? 'fix' : 'todo') : 'done');
  const WORD = { fix: 'needs fixing', todo: 'to do', done: 'complete' };
  const statusLine = dirty ? 'You have unsaved changes.' : isNew ? 'Nothing is sent until you save.' : 'No changes yet.';
  return (
    <>
      <PageHeader title={isNew ? 'New report' : saved.name} back={{ to: base, label: 'Scheduled reports' }} text={isNew ? 'Choose what goes in it, who gets it and when. The preview shows exactly what people will get.' : sentence({ ...report, createdBy: saved.createdBy }, options, user._id)} />
      {saved?.blockedReason && <p className="mb-4 rounded-md bg-warn-soft p-3 text-warn">{saved.blockedReason}</p>}
      <div role="group" aria-label="Show" className="ui-tabs mb-4 grid grid-cols-2 gap-1 rounded-md bg-sunken p-1 xl:hidden">
        {[['form', 'Settings'], ['preview', 'Preview']].map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className="ui-tab min-h-11 rounded font-semibold text-muted aria-pressed:bg-surface aria-pressed:text-text aria-pressed:shadow-sm">{label}</button>)}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className={`ui-card min-w-0 rounded-lg border border-line bg-surface ${view === 'form' ? '' : 'max-xl:hidden'}`}>
          <nav aria-label="Steps" className="border-b border-line p-2">
            <ol className="grid grid-cols-2 gap-1 sm:grid-cols-4 xl:grid-cols-2">
              {STEPS.map((label, i) => {
                const s = state(i);
                return (
                  <li key={label}><button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => i !== step && move(i)} className="flex min-h-12 w-full items-center gap-2 rounded-md px-2.5 py-1 text-left hover:bg-sunken aria-[current=step]:bg-primary-soft">
                    {s === 'done' ? <CircleCheck className="size-5 shrink-0 text-good" aria-hidden /> : s === 'fix' ? <CircleAlert className="size-5 shrink-0 text-bad" aria-hidden /> : <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full border border-field text-xs font-semibold">{i + 1}</span>}
                    <span className="min-w-0"><span className="block text-sm leading-tight font-semibold">{label}</span><span className={`block text-sm leading-tight ${s === 'fix' ? 'text-bad' : 'text-muted'}`}>{WORD[s]}</span></span>
                  </button></li>
                );
              })}
            </ol>
          </nav>
          <div className="p-4 sm:p-5">
            {failure && (
              <div ref={summary} tabIndex={-1} role="alert" className="mb-5 rounded-md bg-bad-soft p-4 text-bad">
                <p className="font-semibold">The report was not saved</p>
                {failure.message && <p className="mt-1 text-sm">{failure.message}</p>}
                {failure.list?.length > 0 && <ul className="mt-1 space-y-1 text-sm">{failure.list.map((p) => <li key={p.field}><button type="button" className="text-left underline underline-offset-2" onClick={() => show(p.field, p.step)}>Step {p.step + 1}: {p.message}</button></li>)}</ul>}
              </div>
            )}
            <h2 ref={heading} tabIndex={-1} className="ui-card-title scroll-mt-24 text-lg font-semibold outline-none">{step + 1}. {STEPS[step]}</h2>
            <p className="mt-0.5 mb-5 text-sm text-muted">{hintFor(step, options.timezone)}</p>
            {step === 0 && <Content report={report} set={set} options={options} names={names} onNames={setNames} errors={errors} onMode={changeMode} modeNote={notes.mode} payload={preview} nextPeriod={timing.data?.periodLabel} />}
            {step === 1 && (
              <div id="field-recipients" tabIndex={-1} className="scroll-mt-24">
                <Recipients value={report.recipients} onChange={(recipients) => set({ recipients })} limit={options.limits.recipients} me={options.me.email} error={errors.recipients} waiting={saved?.waiting} stopped={saved?.stopped} confirm={options.confirm}
                  warning={personal && others ? `This report includes names and emails, and ${plural(others, 'person', 'people')} other than you will get it. Check that they may see them.` : null} />
                {saved?.stopped?.length > 0 && <div className="mt-4 text-sm"><h3 className="font-semibold">Stopped these emails</h3><ul className="mt-1 text-muted">{saved.stopped.map((s) => <li key={s.email} className="break-all">{s.email}</li>)}</ul><p className="mt-1 text-muted">They asked to stop, so every report skips them. Only they can start again, with the link in an email they got.</p></div>}
                {saved?.waiting?.length > 0 && <div className="mt-4 text-sm"><h3 className="font-semibold">Waiting for confirmation</h3><ul className="mt-1 space-y-1 text-muted">{saved.waiting.map((w) => <li key={w.email} className="break-all">{w.email}: {w.problem ? `not asked. ${w.problem}` : w.askedAt ? `asked on ${date(w.askedAt)}` : 'not asked yet'}</li>)}</ul><p className="mt-1 text-muted">An address is asked at most once a week. To ask again after that, use Send now in the list.</p></div>}
              </div>
            )}
            {step === 2 && <div id="field-days" tabIndex={-1} className="scroll-mt-24"><When value={report.schedule} onChange={changeSchedule} preview={timing} cadenceNote={notes.cadence} errors={errors} /></div>}
            {step === 3 && <Delivery report={report} set={(patch) => { if (patch.formats) setNotes((n) => ({ ...n, format: null })); set(patch); }} limits={options.limits} mail={options.mail} preview={timing} errors={errors} formatNote={notes.format} />}
            {step === 0 && notes.format && <p role="status" className="mt-4 rounded-md bg-primary-soft p-3 text-sm text-primary">{notes.format}</p>}
            <div className="mt-8 flex justify-between gap-3 border-t border-line pt-4">
              {step > 0 ? <Button variant="secondary" onClick={() => move(step - 1)}>Back</Button> : <span />}
              {step < 3 ? <Button variant="secondary" onClick={() => move(step + 1)}>Next: {STEPS[step + 1]}</Button> : <span className="self-center text-right text-sm text-muted">{scheduleLabel(report.schedule)}</span>}
            </div>
          </div>
        </div>
        <div className={`min-w-0 xl:sticky xl:top-20 ${view === 'preview' ? '' : 'max-xl:hidden'}`}><Preview report={preview} recipients={payload.recipients} options={options} nextRun={timing.data?.nextRuns?.[0]} /></div>
      </div>
      <div className="ui-save-bar sticky bottom-0 z-20 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-t border-line bg-surface px-4 py-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-t-lg lg:border-x">
        <p className="mr-auto flex items-center gap-2 text-sm text-muted max-sm:hidden" role="status">{dirty && <span aria-hidden className="size-2 rounded-full bg-warn" />}{statusLine}</p>
        <Button variant="ghost" className="max-sm:px-3" onClick={() => guard.leave(base)}>Cancel</Button>
        <Button variant="secondary" className="max-sm:px-3" icon={Send} onClick={() => setTesting(true)}>Send a test…</Button>
        <Button className="max-sm:flex-1" busy={saving} disabled={!isNew && !dirty} onClick={save}>{isNew ? 'Save and turn on' : 'Save changes'}</Button>
      </div>
      {testing && <TestDialog report={{ ...payload, name: preview.name, recipients: preview.recipients }} problems={problems} options={options} onClose={() => setTesting(false)} onFix={(p) => show(p.field, p.step)} />}
      {guard.dialog}
    </>
  );
}

function ReadOnly({ report, options, base }) {
  const { user } = useAuth();
  const { parts, sheets } = ticked(report, options);
  return (
    <>
      <PageHeader title={report.name} back={{ to: base, label: 'Scheduled reports' }} text={sentence(report, options, user._id)} />
      <p className="mb-6 flex gap-2 rounded-md bg-primary-soft p-3 text-primary"><Lock className="mt-0.5 size-5 shrink-0" aria-hidden />{report.readOnlyReason ?? 'You can look at this report, but not change it.'}</p>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <dl className="ui-card space-y-4 rounded-lg border border-line bg-surface p-5">
          {[['Covers', report.coversLine], ['Shows', [...parts, ...sheets].map((s) => s.label).join(', ') + (report.loginHistory ? ', Login history' : '')], ['Goes to', report.recipients.join(', ')], ['Sent', `${scheduleLabel(report.schedule)} (${report.schedule.timezone})`], ['Subject', report.subject || report.name], ['Message', report.note || 'None']].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}
          <div><dt className="text-sm text-muted">What people received</dt><dd className="mt-1"><Button variant="secondary" size="sm" icon={HistoryIcon} to={`${base}?tab=history&s_report=${report._id}`}>Open sent history</Button></dd></div>
        </dl>
        {report.canPreview && <Preview savedId={report._id} report={report} recipients={report.recipients} options={options} nextRun={report.state === 'on' ? report.nextRuns?.[0] : null} />}
      </div>
    </>
  );
}

function Builder() {
  const { id } = useParams();
  const base = useBase();
  const [params] = useSearchParams();
  const { can, user } = useAuth();
  const copy = id ? null : params.get('from');
  const options = useApi(`${API}/options`);
  const source = useApi(id || copy ? `${API}/${id ?? copy}` : null);
  useTitle(id ? source.data?.name ?? 'Scheduled report' : 'New report');
  const both = { data: options.data && (!(id || copy) || source.data) ? { o: options.data, r: source.data } : null, error: options.error ?? source.error, reload: () => { if (options.error) options.reload(); if (source.error) source.reload(); } };
  if (!both.data) return <><PageHeader title={id ? 'Scheduled report' : 'New report'} back={{ to: base, label: 'Scheduled reports' }} /><Loaded query={both}>{() => null}</Loaded></>;
  const { o, r } = both.data;
  const mayEdit = user.role === 'partner' || can('reports.manage');
  if (id && (r.readOnly || !mayEdit)) return <ReadOnly report={r} options={o} base={base} />;
  if (!mayEdit) return <PageHeader title="New report" back={{ to: base, label: 'Scheduled reports' }} text="Your role can look at scheduled reports but not make them. Ask a super admin for the reports permission." />;
  const blank = emptyReport(o.timezone);
  const preset = o.startingPoints.find((s) => s.key === params.get('start'))?.preset;
  const start = copy ? { ...r, name: `Copy of ${r.name}`.slice(0, o.limits.name) } : preset ? { ...blank, ...preset, about: { ...blank.about, ...preset.about }, schedule: { ...blank.schedule, ...preset.schedule } } : null;
  return <Editor key={id ?? `${copy}${params.get('start')}`} saved={id ? r : null} start={start} options={o} base={base} />;
}

export default function ReportBuilder() { return <Boundary><Builder /></Boundary>; }
