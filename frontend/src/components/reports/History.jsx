/* featureos:scheduled-reports-module@1.0.8 */
import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Loaded, Modal, Status } from '@/components/ui';
import { download } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import Explain from './Explain';
import { plural } from './report';

const SEND = {
  sent: { label: 'Sent', tone: 'good' }, partial: { label: 'Some not sent', tone: 'warn' }, failed: { label: 'Not sent', tone: 'bad' }, sending: { label: 'Sending', tone: 'info' },
  skipped: { label: 'Skipped', tone: 'neutral' }, not_configured: { label: 'Not sent: email not set up', tone: 'warn' }, stopped: { label: 'Everyone stopped it', tone: 'neutral' },
};
const PERSON = { sent: { label: 'Sent', tone: 'good' }, failed: { label: 'Not sent', tone: 'bad' }, stopped: { label: 'Stopped', tone: 'neutral' }, waiting: { label: 'Waiting for confirmation', tone: 'warn' }, not_configured: { label: 'Not sent', tone: 'warn' }, pending: { label: 'Next in line', tone: 'info' }, sending: { label: 'Sending', tone: 'info' } };
const MEANS = 'Sent means the mail server accepted the email. It cannot promise that somebody has read it.';

/** While an email is on its way its result is not known yet, so look again until it is. */
function useWhileSending(sending, reload) {
  useEffect(() => {
    if (!sending) return undefined;
    const timer = setInterval(reload, 3000);
    return () => clearInterval(timer);
  }, [sending, reload]);
}

export function Files({ send }) {
  const { run, busy } = useAction();
  const files = ['pdf', 'xlsx'].filter((k) => send.files?.[k]);
  if (send.filesRemoved) return <span className="text-sm text-muted">No longer kept</span>;
  if (!files.length) return <span className="text-muted">None</span>;
  return <span className="flex flex-wrap gap-2">{files.map((k) => <Button key={k} size="sm" variant="secondary" icon={Download} busy={busy === k} aria-label={`Download the ${k === 'pdf' ? 'PDF' : 'Excel file'} of ${send.reportName}, ${dateTime(send.createdAt)}`} onClick={() => run(() => download(`/scheduled-reports/sends/${send._id}/${k}`, send.files[k].name), { name: k })}>{k === 'pdf' ? 'PDF' : 'Excel'}</Button>)}</span>;
}

export function SendDialog({ id, onClose }) {
  const query = useApi(`/scheduled-reports/sends/${id}`);
  useWhileSending(query.data?.status === 'sending', query.reload);
  return (
    <Modal wide title={query.data?.reportName ?? 'Sent report'} onClose={onClose}>
      <Loaded query={query}>{(s) => (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2"><Status of={SEND} value={s.status} />{s.late && <Badge tone="warn">Sent late</Badge>}<span className="text-sm text-muted">{dateTime(s.createdAt)} · {s.kind === 'manual' ? 'sent by hand' : 'on schedule'}</span></div>
          {s.reason && <p className="rounded-md bg-sunken p-3">{s.reason}</p>}
          <dl className="grid gap-3 sm:grid-cols-2"><div><dt className="text-sm text-muted">Subject</dt><dd className="break-words">{s.subject || 'No email was made'}</dd></div><div><dt className="text-sm text-muted">Covers</dt><dd>{s.periodLabel}</dd></div><div><dt className="text-sm text-muted">Files of this report</dt><dd className="mt-1"><Files send={s} />{s.filesRemoved && <span className="block text-sm text-muted">Files are deleted 30 days after sending, when the links in the email stop working.</span>}</dd></div></dl>
          <section><h3 className="font-semibold">Result for each person</h3><p className="text-sm text-muted">{MEANS}</p>
            {s.recipients.length ? <ul className="mt-2 divide-y divide-line rounded-md border border-line">{s.recipients.map((r) => <li key={r.email} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5"><span className="min-w-0"><span className="block break-all">{r.email}</span>{r.problem && <span className="block text-sm text-bad">{r.problem}</span>}{r.error && <span className="block text-sm break-words text-muted">The mail server said: {r.error}</span>}</span><Status of={PERSON} value={r.status} /></li>)}</ul> : <p className="mt-2 text-muted">Nobody was sent this one.</p>}</section>
        </div>
      )}</Loaded>
    </Modal>
  );
}

const COLUMNS = (onOpen) => [
  { key: 'reportName', label: 'Report', fill: true, locked: true, cell: (s) => <div className="min-w-48"><button type="button" className="text-left font-semibold text-primary underline-offset-4 hover:underline" onClick={() => onOpen(s._id)}>{s.reportName}</button><p className="text-sm break-words text-muted">{s.subject}</p></div> },
  { key: 'createdAt', label: 'When', type: 'datetime', cell: (s) => <><span className="block">{dateTime(s.createdAt)}</span><span className="text-sm text-muted">{s.kind === 'manual' ? 'Sent by hand' : s.late ? 'On schedule, late' : 'On schedule'}</span></> },
  { key: 'periodLabel', label: 'Covers', cell: (s) => <span className="whitespace-nowrap">{s.periodLabel}</span> },
  { key: 'status', label: 'Result', cell: (s) => <span className="inline-flex flex-col gap-1"><span><Status of={SEND} value={s.status} /></span>{s.reason && <span className="max-w-72 text-sm break-words whitespace-normal text-muted">{s.reason}</span>}</span> },
  { key: 'people', label: 'People', cell: (s) => <Explain about="the result" lines={MEANS} className="text-left whitespace-nowrap">{[s.counts.sent && `${s.counts.sent} sent`, s.counts.failed && `${s.counts.failed} not sent`, s.counts.skipped && `${s.counts.skipped} stopped`, s.counts.waiting && `${s.counts.waiting} waiting for confirmation`].filter(Boolean).join(', ') || plural(s.recipients.length, 'person', 'people')}</Explain> },
  { key: 'files', label: 'Files', cell: (s) => <Files send={s} /> },
];

/** Every email that went out or should have, kept even after its report is deleted. */
export default function History({ reports }) {
  const [open, setOpen] = useState(null);
  const table = useRef(null);
  const waiting = useApi('/scheduled-reports/sends', { status: 'sending', limit: 1 });
  const left = waiting.meta?.total;
  useWhileSending(left > 0, waiting.reload);
  useEffect(() => { if (left !== undefined) table.current?.reload(); }, [left]);
  return (
    <>
      <DataTable ref={table} name="Sent history" url="/scheduled-reports/sends" paramPrefix="s" columns={COLUMNS(setOpen)} rowName={(s) => `${s.reportName}, ${dateTime(s.createdAt)}`}
        quickFilters={[{ name: 'status', label: 'Result', options: Object.entries(SEND).map(([value, s]) => ({ value, label: s.label })) }, { name: 'report', label: 'Report', options: reports.map((r) => ({ value: r._id, label: r.name })) }]}
        rowActions={[{ key: 'open', label: 'See each person\'s result', onSelect: (s) => setOpen(s._id) }]}
        empty={{ title: 'Nothing has been sent yet', text: 'Every scheduled email is listed here with its result for each person, even when it was skipped or failed.' }} />
      {open && <SendDialog id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
