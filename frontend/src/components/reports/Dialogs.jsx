/* featureos:scheduled-reports-module@1.0.8 */
import { ChevronRight, CircleCheck, Send } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, FormError, Loaded, Modal } from '@/components/ui';
import { api } from '@/lib/api';

/** "What do you want to send?" Custom first, then the ready starts built from this product's own parts. */
export function NewReportDialog({ base, options, onClose }) {
  const row = 'flex min-h-11 items-center gap-3 rounded-md border border-line p-4 hover:border-primary hover:bg-primary-soft';
  return (
    <Modal title="What do you want to send?" onClose={onClose}>
      <h3 className="mb-3 text-sm font-semibold text-muted">Make a new report</h3>
      <ul className="space-y-3">
        <li><Link to={`${base}/new`} className={row}><span className="min-w-0 flex-1"><span className="block font-semibold">Custom report</span><span className="block text-sm text-muted">Start empty and pick every part yourself.</span></span><ChevronRight className="size-5 shrink-0 text-muted" aria-hidden /></Link></li>
        <Loaded query={options} rows={2}>{(o) => o.startingPoints.filter((s) => s.key !== 'custom').map((s) => (
          <li key={s.key}><Link to={`${base}/new?start=${encodeURIComponent(s.key)}`} className={row}><span className="min-w-0 flex-1"><span className="block font-semibold">{s.label}</span><span className="block text-sm text-muted">{s.description}</span></span><ChevronRight className="size-5 shrink-0 text-muted" aria-hidden /></Link></li>
        ))}</Loaded>
      </ul>
      <p className="mt-4 text-sm text-muted">Account and certificate emails are sent on their own and are not listed here.</p>
    </Modal>
  );
}

/** Whether email can leave this server, in plain words. */
export function MailState({ mail, className = '' }) {
  if (!mail) return null;
  if (!mail.configured) return <p className={`rounded-md bg-warn-soft p-3 text-sm text-warn ${className}`}><strong>Email is not set up on this server, so nothing can be delivered yet.</strong> You can still build and save reports. {mail.missing?.length > 0 && `Missing server settings: ${mail.missing.join(', ')}.`}</p>;
  return <p className={`text-sm text-muted ${className}`}>Sends from {mail.from}. {mail.status}</p>;
}

/** Sends the report on screen, saved or not, to the person pressing the button and nobody else. */
export function TestDialog({ report, problems, options, onClose, onFix }) {
  const [state, setState] = useState({ busy: false, error: null, result: null });
  const blocking = problems.filter((p) => !['recipients', 'name'].includes(p.field));
  const send = async () => {
    setState({ busy: true, error: null, result: null });
    try {
      const r = await api.post('/scheduled-reports/test', { report });
      setState(r.data.status === 'sent' ? { busy: false, error: null, result: r.data } : { busy: false, error: new Error(r.data.error ? `${r.data.message} It said: "${r.data.error}"` : r.data.message), result: null });
    } catch (error) { setState({ busy: false, error, result: null }); }
  };
  return (
    <Modal title="Send a test to me" onClose={onClose}>
      <div className="space-y-4">
        <p>One email goes to <strong className="break-all">{options.me.email}</strong> and to nobody else. It is marked as a test, uses the report exactly as it is on screen, and does not count as a scheduled email.</p>
        <MailState mail={options.mail} />
        {blocking.length > 0 && <div className="rounded-md bg-bad-soft p-3 text-sm text-bad"><p className="font-semibold">Fix this first</p><ul className="mt-1 space-y-1">{blocking.map((p) => <li key={p.field}><button type="button" className="text-left underline underline-offset-2" onClick={() => onFix(p)}>{p.message}</button></li>)}</ul></div>}
        <FormError error={state.error} />
        {state.result && <p role="status" className="flex gap-2 rounded-md bg-good-soft p-3 text-sm text-good"><CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />{state.result.message ?? 'The mail server accepted the test. Check your inbox.'}</p>}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        {!blocking.length && options.mail.configured && <Button icon={Send} busy={state.busy} onClick={send}>{state.error ? 'Try again' : state.result ? 'Send another' : 'Send the test'}</Button>}
      </div>
    </Modal>
  );
}
