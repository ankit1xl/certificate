// featureos:table-standard-format1@1.8.2
import { Download } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PriceBreakdown from '@/components/PriceBreakdown';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Card, Confirm, FormError, Loaded, PageHeader, Stat, StatStrip, Status, Tabs, Two } from '@/components/ui';
import { api, download } from '@/lib/api';
import { dateTime, money, number } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

function Rows({ upload: u, table }) {
  const [tab, setTab] = useState(u.invalidRows ? 'bad' : 'good');
  const problems = tab === 'bad';
  return (
    <div className="min-w-0">
      <Tabs label="Show rows" value={tab} onChange={setTab} tabs={[{ value: 'good', label: `Ready (${number(u.validRows)})` }, { value: 'bad', label: `With problems (${number(u.invalidRows)})` }]} />
      <DataTable key={tab} paramPrefix={tab} name={problems ? 'Rows with problems' : 'Rows ready to import'} defaultLimit={50} rowKey={(r) => r.rowNumber} ref={table} url={`/partners/uploads/${u._id}/rows`} source="upload-rows" params={{ upload: u._id, valid: String(!problems) }} rowName={(r) => `row ${r.rowNumber}`} empty={{ title: problems ? 'No problems found' : 'No rows are ready to import' }} columns={[
        { key: 'rowNumber', label: 'Row', type: 'number' }, { key: 'name', label: 'Student', locked: true, cell: (r) => <Two a={r.name || '(no name)'} b={r.email || '(no email)'} /> }, { key: 'email', label: 'Email', hidden: true }, { key: 'phone', label: 'Phone', hidden: true },
        problems ? { key: 'problems', label: 'Problems', fill: true, value: (r) => r.problems.join('; '), cell: (r) => <ul className="min-w-56 text-bad">{r.problems.map((p) => <li key={p}>{p}</li>)}</ul> } : null,
        { key: 'course', label: 'Course', cell: (r) => <Two a={r.course || '(no course)'} b={CERT_TYPE[r.certificateType] ?? r.certificateType} /> }, { key: 'certificateType', label: 'Certificate', hidden: true, value: (r) => CERT_TYPE[r.certificateType] ?? r.certificateType },
        problems ? null : { key: 'notes', label: 'Notes', fill: true, value: (r) => r.notes.join('; '), cell: (r) => (r.notes.length ? <ul className="min-w-40 text-sm text-muted">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null) },
      ].filter(Boolean)} />
    </div>
  );
}
export default function UploadDetail() {
  const { id } = useParams();
  const query = useApi(`/partners/uploads/${id}`);
  const { run, busy } = useAction();
  const navigate = useNavigate();
  const table = useRef(null);
  const [discarding, setDiscarding] = useState(false);
  useTitle('Student upload');
  const confirm = async () => { const r = await run(() => api.post(`/partners/uploads/${id}/confirm`), { name: 'confirm' }); if (r.ok) navigate(`/partner/payments/${r.data._id}`); else { query.reload(); table.current?.reload(); } };
  return <Loaded query={query}>{({ upload: u, quote, pricingProblem }) => (
    <>
      <PageHeader title={u.originalName} text={`Uploaded ${dateTime(u.createdAt)}`} back={{ to: '/partner/uploads', label: 'Upload history' }}>
        <Status of={STATUS.upload} value={u.status} />{u.invalidRows > 0 && <Button size="sm" variant="secondary" icon={Download} busy={busy === 'errors'} onClick={() => run(() => download(`/partners/uploads/${id}/errors`, 'upload-errors.xlsx'), { name: 'errors' })}>Download error report</Button>}
      </PageHeader>
      <StatStrip className="grid-cols-3"><Stat label="Rows in file" value={number(u.totalRows)} /><Stat label={u.status === 'confirmed' ? 'Imported' : 'Ready to import'} value={number(u.validRows)} /><Stat label="With problems" value={number(u.invalidRows)} /></StatStrip>
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_24rem]">
        <Rows key={u.status} upload={u} table={table} />
        <Card title={u.status === 'preview' ? 'Cost' : 'Payment'} className="max-xl:order-first">
          {u.status === 'preview' ? (
            <div className="space-y-5">
              {quote && <PriceBreakdown quote={quote} />}
              {pricingProblem && <FormError error={{ message: pricingProblem }} />}
              {u.validRows === 0 && <p className="text-muted">Fix the problems in your file and upload it again.</p>}
              {u.invalidRows > 0 && u.validRows > 0 && <p className="text-sm text-muted">Rows with problems are left out. You can fix them and upload them later.</p>}
              <div className="flex flex-wrap gap-2"><Button disabled={!quote} busy={busy === 'confirm'} onClick={confirm}>Import {number(u.validRows)} {u.validRows === 1 ? 'row' : 'rows'}</Button><Button variant="danger" onClick={() => setDiscarding(true)}>Discard</Button></div>
            </div>
          ) : u.payment ? <div className="space-y-4"><p className="flex items-center justify-between"><span className="text-2xl font-semibold">{money(u.payment.amount)}</span><Status of={STATUS.payment} value={u.payment.status} /></p><Button to={`/partner/payments/${u.payment._id}`}>{['pending', 'initiated', 'failed'].includes(u.payment.status) ? 'Go to payment' : 'View payment'}</Button></div> : <Badge>Processing</Badge>}
        </Card>
      </div>
      {discarding && <Confirm title="Discard this upload?" text="The preview is removed. No students have been saved." action="Discard upload" danger busy={busy === 'discard'} onClose={() => setDiscarding(false)} onConfirm={async () => { const r = await run(() => api.delete(`/partners/uploads/${id}`), { name: 'discard' }); if (r.ok) navigate('/partner/upload'); return false; }} />}
    </>
  )}</Loaded>;
}
