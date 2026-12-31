/* featureos:scheduled-reports-module@1.0.8 */
import { CircleAlert, CircleCheck, Copy, History as HistoryIcon, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Boundary, { useBase } from '@/components/reports/Boundary';
import { MailState, NewReportDialog } from '@/components/reports/Dialogs';
import History from '@/components/reports/History';
import { zoned } from '@/components/reports/parts';
import { plural, scheduleLabel, sentence } from '@/components/reports/report';
import DataTable from '@/components/table/DataTable';
import { Button, Confirm, PageHeader, TextLink } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useApi, useTitle } from '@/lib/hooks';

const API = '/scheduled-reports';
const VIEWS = [{ value: 'list', label: 'Reports' }, { value: 'history', label: 'Sent history' }];

function Toggle({ report, busy, onChange }) {
  const on = report.state === 'on';
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={`${report.name} is ${on ? 'on' : 'off'}`} aria-busy={busy || undefined} onClick={() => !busy && onChange(!on)} className="inline-flex min-h-9 items-center gap-2 rounded pointer-coarse:min-h-11">
      <span aria-hidden className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-primary' : 'justify-start bg-field'} ${busy ? 'opacity-50' : ''}`}><span className="size-5 rounded-full bg-surface" /></span>
      <span className="text-sm font-semibold">{on ? 'On' : 'Off'}</span>
    </button>
  );
}

/** Who a report reaches today: everyone except those who stopped or have not confirmed yet. */
const reached = (r) => plural(r.recipients.length - (r.stopped?.length ?? 0) - (r.waiting?.length ?? 0), 'person', 'people');
const leftOut = (r) => [r.waiting?.length && `${r.waiting.length} waiting for confirmation`, r.stopped?.length && `${r.stopped.length} stopped`].filter(Boolean);

/** What happened to an action, kept next to the row it was about. */
function RowNote({ note, onRetry, onClose }) {
  const bad = note.tone === 'bad';
  return (
    <div role={bad ? 'alert' : 'status'} className={`mt-2 flex max-w-xl items-start gap-2 rounded-md py-1 pl-3 text-sm ${{ bad: 'bg-bad-soft text-bad', good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn' }[note.tone]}`}>
      {note.tone === 'good' ? <CircleCheck className="mt-1.5 size-4 shrink-0" aria-hidden /> : <CircleAlert className="mt-1.5 size-4 shrink-0" aria-hidden />}
      <p className="min-w-0 flex-1 py-1 text-left break-words">{note.text}{note.retry && <button type="button" className="ml-2 font-semibold underline underline-offset-2" onClick={onRetry}>Try again</button>}</p>
      <button type="button" aria-label="Dismiss" className="grid size-8 shrink-0 place-items-center rounded pointer-coarse:size-11" onClick={onClose}><X className="size-4" aria-hidden /></button>
    </div>
  );
}

function List({ base, options, mayEdit, summary, onNew }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const table = useRef(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState({});
  const [asking, setAsking] = useState(null);
  const say = (id, note) => setNotes((n) => ({ ...n, [id]: note }));
  const refresh = () => { table.current?.reload(); summary.reload(); };

  /** A rule that said no reads as a refusal; something that broke reads as a failure and can be tried again. */
  const act = async (r, call, { past, verb, done }) => {
    say(r._id, null);
    setBusy((b) => ({ ...b, [r._id]: true }));
    try {
      const result = await call();
      say(r._id, done?.(result.data) ?? null);
      refresh();
      return true;
    } catch (error) {
      const refused = error.status >= 400 && error.status < 500 && error.status !== 429;
      say(r._id, { tone: 'bad', text: refused ? `"${r.name}" was not ${past}: ${error.message}` : `Could not ${verb} "${r.name}". ${error.message}`, retry: refused ? null : () => act(r, call, { past, verb, done }) });
      return false;
    } finally { setBusy((b) => ({ ...b, [r._id]: false })); }
  };
  const toggle = (r, on) => act(r, () => api.post(`${API}/${r._id}/state`, { state: on ? 'on' : 'off' }), { past: on ? 'turned on' : 'turned off', verb: on ? 'turn on' : 'turn off' });
  const sendNow = (r) => act(r, () => api.post(`${API}/${r._id}/send-now`), { past: 'sent', verb: 'send', done: (s) => {
    if (s.status === 'sent') return { tone: 'good', text: `Sent to ${plural(s.counts.sent, 'person', 'people')}. ${s.counts.waiting ? `${plural(s.counts.waiting, 'address', 'addresses')} still waiting for confirmation. ` : ''}See Sent history for each result.` };
    if (s.status === 'sending') return { tone: 'good', text: 'Sending now. Sent history shows each result when it is done.' };
    if (s.status === 'not_configured') return { tone: 'warn', text: 'Nothing was sent, because email is not set up on this server. The files are kept in Sent history.' };
    return { tone: s.status === 'failed' ? 'bad' : 'warn', text: s.reason || 'It was not sent to everyone. See Sent history for each result.' };
  } });

  const columns = useMemo(() => [
    { key: 'name', label: 'Report', fill: true, locked: true, cell: (r) => (
      <div className="min-w-56">
        <TextLink to={`${base}/${r._id}`} className="break-words">{r.name}</TextLink>
        <p className="text-sm break-words text-muted">{options ? sentence(r, options, user._id) : ' '}</p>
        {r.readOnly && <p className="text-sm text-muted">{r.readOnlyReason}</p>}
        {r.blockedReason && <p className="text-sm text-bad">{r.blockedReason}</p>}
        {notes[r._id] && <RowNote note={notes[r._id]} onRetry={notes[r._id].retry} onClose={() => say(r._id, null)} />}
      </div>
    ) },
    { key: 'recipients', label: 'Goes to', cell: (r) => <span title={r.recipients.join(', ')}>{plural(r.recipients.length, 'person', 'people')}{leftOut(r).map((t) => <span key={t} className="block text-sm text-muted">{t}</span>)}</span> },
    { key: 'schedule', label: 'Next email', cell: (r) => <><span className="block whitespace-nowrap">{r.state === 'on' && r.nextRuns?.[0] ? zoned(r.nextRuns[0], r.schedule.timezone) : 'Not while it is off'}</span><span className="block text-sm text-muted">{scheduleLabel(r.schedule)}</span></> },
    { key: 'state', label: 'On or off', cell: (r) => (mayEdit && !r.readOnly ? <Toggle report={r} busy={busy[r._id]} onChange={(on) => toggle(r, on)} /> : r.state === 'on' ? 'On' : 'Off') },
  // eslint-disable-next-line react-hooks/exhaustive-deps -- toggle only closes over stable setters and the table handle
  ], [base, options, user._id, notes, busy, mayEdit]);
  const editable = (r) => mayEdit && !r.readOnly;
  return (
    <>
      <DataTable ref={table} name="Scheduled reports" url={API} columns={columns} rowName={(r) => r.name}
        quickFilters={[{ name: 'state', label: 'On or off', options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] }]}
        rowActions={[
          { key: 'edit', label: 'Edit', icon: Pencil, show: editable, onSelect: (r) => navigate(`${base}/${r._id}`) },
          { key: 'send', label: 'Send now', icon: Send, show: editable, onSelect: (r) => setAsking({ kind: 'send', r }) },
          { key: 'copy', label: 'Duplicate', icon: Copy, show: editable, onSelect: (r) => navigate(`${base}/new?from=${r._id}`) },
          { key: 'history', label: 'Sent history', icon: HistoryIcon, onSelect: (r) => setParams({ tab: 'history', s_report: r._id }) },
          { key: 'delete', label: 'Delete', icon: Trash2, danger: true, show: editable, onSelect: (r) => setAsking({ kind: 'delete', r }) },
        ]}
        empty={{ title: 'No scheduled reports yet', text: 'Pick what goes in a report, who gets it and when. It is then emailed on that schedule.', action: mayEdit ? <Button icon={Plus} onClick={onNew}>New report</Button> : null }} />
      {asking?.kind === 'send' && <Confirm title={`Send "${asking.r.name}" now?`} text={`It goes to ${reached(asking.r)} straight away, for the latest full period. The schedule does not change.${leftOut(asking.r).length ? ` Skipped: ${leftOut(asking.r).join(', ')}.` : ''}${options && !options.mail.configured ? ' Email is not set up on this server, so nothing will be delivered.' : ''}`} action="Send now" onClose={() => setAsking(null)} onConfirm={() => { sendNow(asking.r); return true; }} />}
      {asking?.kind === 'delete' && <Confirm danger title={`Delete "${asking.r.name}"?`} text={`"${asking.r.name}" stops being sent to ${plural(asking.r.recipients.length, 'person', 'people')}. The links in emails already sent stop working at once, with the files behind them. Sent history keeps its rows. This cannot be undone.`} action="Delete report" busy={busy[asking.r._id]} onClose={() => setAsking(null)}
        onConfirm={async () => { const { r } = asking; await act(r, () => api.delete(`${API}/${r._id}`), { past: 'deleted', verb: 'delete' }); return true; }} />}
    </>
  );
}

function Screen() {
  const base = useBase();
  const { can, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'history' ? 'history' : 'list';
  const creating = params.get('new') === '1';
  const options = useApi(`${API}/options`);
  const summary = useApi(API, { limit: 100 });
  const mayEdit = user.role === 'partner' || can('reports.manage');
  const scope = user.role === 'partner' ? 'Everything here counts only your own students and certificates.' : null;
  useTitle(tab === 'history' ? 'Sent reports' : 'Scheduled reports');
  const total = summary.meta?.total ?? 0;
  const ask = () => setParams(tab === 'history' ? { new: '1' } : (p) => { const n = new URLSearchParams(p); n.set('new', '1'); return n; });
  const close = () => setParams((p) => { const n = new URLSearchParams(p); n.delete('new'); return n; }, { replace: true });
  return (
    <>
      <PageHeader title="Scheduled reports" text={['Reports that are emailed on their own, on the days you choose.', scope].filter(Boolean).join(' ')} />
      <div className="ui-tab-bar mb-6 flex flex-wrap items-center gap-x-1 border-b border-line">
        <nav aria-label="Scheduled reports views" className="ui-tabs flex gap-1">
          {VIEWS.map((v) => <button key={v.value} type="button" aria-current={tab === v.value ? 'page' : undefined} onClick={() => setParams(v.value === 'list' ? {} : { tab: v.value })} className={`ui-tab min-h-11 border-b-2 px-4 font-semibold whitespace-nowrap ${tab === v.value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text'}`}>{v.label}</button>)}
        </nav>
        {mayEdit && <Button size="sm" icon={Plus} className="my-1 ml-2 pointer-coarse:min-h-11" onClick={ask}>New report</Button>}
        {total > 0 && <p role="status" className="ml-auto py-2 text-sm text-muted">{summary.meta.on ?? 0} of {plural(total, 'report')} on</p>}
      </div>
      {options.data && !options.data.mail.configured && <MailState mail={options.data.mail} className="mb-4" />}
      {options.error && options.error.code !== 'FORBIDDEN' && <p role="alert" className="mb-4 rounded-md bg-bad-soft p-3 text-sm text-bad">Some details are missing: {options.error.message} <button type="button" className="font-semibold underline" onClick={options.reload}>Try again</button></p>}
      {tab === 'history' ? <History reports={summary.data ?? []} /> : <List base={base} options={options.data} mayEdit={mayEdit} summary={summary} onNew={ask} />}
      {creating && mayEdit && <NewReportDialog base={base} options={options} onClose={close} />}
    </>
  );
}

export default function ScheduledReports() { return <Boundary><Screen /></Boundary>; }
