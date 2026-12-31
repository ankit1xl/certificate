// featureos:table-standard-format1@1.8.2
import { Award, Download } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Button, Card, Confirm, Details, Loaded, PageHeader, Status, TextLink } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api, download } from '@/lib/api';
import { date, device } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

export default function CertificateDetail() {
  const { id } = useParams();
  const query = useApi(`/certificates/${id}`);
  const { can } = useAuth();
  const { run, busy } = useAction();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  useTitle(query.data?.certificate.certificateId);
  return <Loaded query={query}>{({ certificate: c, history }) => (
    <>
      <PageHeader title={c.certificateId} text={`${CERT_TYPE[c.type]} certificate for ${c.studentName}`} back={{ to: '/admin/certificates', label: 'Certificates' }}>
        <Button variant="secondary" icon={Download} busy={busy === 'pdf'} onClick={() => run(() => download(`/certificates/${id}/download`, `${c.certificateId}.pdf`), { name: 'pdf' })}>Download PDF</Button>
        {can('certificates.manage') && c.isCurrent && <><Button variant="secondary" onClick={() => setDialog('reissue')}>Reissue</Button>{c.status === 'valid' && <Button variant="danger" onClick={() => setDialog('revoke')}>Revoke</Button>}</>}
      </PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card icon={Award} title="Details" action={<Status of={STATUS.certificate} value={c.status} />}><Details items={[['Student', <TextLink key="s" to={`/admin/students/${c.student}`}>{c.studentName}</TextLink>], ['Course', c.courseName], ['Issued', date(c.issueDate)], ['Issued by', c.organizationName], ['Created', { automatic: 'Automatically', manual: 'By staff', reissue: 'As a replacement' }[c.source]], c.status === 'revoked' && ['Revoked', `${date(c.revokedAt)}: ${c.revokedReason}`], ['Verification page', <TextLink key="v" to={`/verify/${c.certificateId}`}>Open</TextLink>]]} /></Card>
        <DataTable title="History" name="History" rows={history} paramPrefix="his" source={can('settings.view') ? 'admin-audit' : undefined} params={{ entityType: 'Certificate', entityId: c._id }} empty={{ title: 'No history' }} columns={[
          { key: 'action', label: 'Action', locked: true, fill: true, cell: (h) => h.action.replace('certificate.', '').replace(/^./, (x) => x.toUpperCase()) }, { key: 'summary', label: 'Details' }, { key: 'actorName', label: 'Who' }, { key: 'createdAt', label: 'When', type: 'datetime' },
        ]} />
        <div className="min-w-0 xl:col-span-2"><DataTable title="Verification history" name="Verification history" url="/admin/certificates/verifications" source="admin-verifications" params={{ certificate: id }} paramPrefix="ver" empty={{ title: 'Nobody has verified this certificate yet' }} rowName={(v) => `check of ${v.queriedId}`} columns={[
          { key: 'createdAt', label: 'When', type: 'datetime', locked: true }, { key: 'queriedId', label: 'ID entered', hidden: true }, { key: 'result', label: 'Result', status: STATUS.certificate }, { key: 'method', label: 'How' }, { key: 'userAgent', label: 'Device', fill: true, cell: (v) => device(v.userAgent) },
        ]} /></div>
      </div>
      {dialog === 'revoke' && <Confirm danger title={`Revoke ${c.certificateId}?`} text="The verification page will show it as revoked and the student is told by email. The reason is only visible to staff." reasonLabel="Reason" action="Revoke certificate" busy={busy} onClose={() => setDialog(null)} onConfirm={async (reason) => { const r = await run(() => api.post(`/certificates/${id}/revoke`, { reason })); if (r.ok) query.reload(); return r.ok; }} />}
      {dialog === 'reissue' && <Confirm title="Reissue this certificate?" text="A new certificate with a new ID is created using the student's current name. The old one is revoked." reasonLabel="Reason" action="Reissue certificate" busy={busy} onClose={() => setDialog(null)} onConfirm={async (reason) => { const r = await run(() => api.post(`/certificates/${id}/reissue`, { reason })); if (r.ok) navigate(`/admin/certificates/${r.data._id}`); return r.ok; }} />}
    </>
  )}</Loaded>;
}
