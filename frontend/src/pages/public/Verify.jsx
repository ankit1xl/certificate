import { CircleX, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Details, ErrorState, Field, Skeleton } from '@/components/ui';
import { date } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE } from '@/lib/labels';

const RESULT = {
  valid: { icon: ShieldCheck, title: 'Certificate Verified Successfully', text: 'This certificate is genuine and currently valid.', box: 'border-good', head: 'bg-good-soft text-good' },
  revoked: { icon: TriangleAlert, title: 'Certificate Revoked', text: 'This certificate was issued but has since been withdrawn. It should not be accepted.', box: 'border-warn', head: 'bg-warn-soft text-warn' },
  invalid: { icon: CircleX, title: 'Certificate Not Found', text: 'No certificate has this ID. Check it for typing mistakes. If it is correct, the certificate was not issued here.', box: 'border-bad', head: 'bg-bad-soft text-bad' },
};
function Result({ data }) {
  const r = RESULT[data.status];
  const rows = { valid: [['Student name', data.studentName], ['Course name', data.courseName], ['Certificate type', CERT_TYPE[data.type]], ['Issue date', date(data.issueDate)], ['Issued by', data.organizationName]], revoked: [['Revoked on', date(data.revokedAt)], ['Issued by', data.organizationName]], invalid: [] }[data.status];
  return (
    <section role="status" className={`overflow-hidden rounded-lg border-2 bg-surface ${r.box}`}>
      <div className={`flex items-start gap-4 p-5 ${r.head}`}><r.icon className="mt-0.5 size-8 shrink-0" aria-hidden /><div><h2 className="text-xl font-semibold">{r.title}</h2><p className="mt-1 text-text">{r.text}</p></div></div>
      <div className="p-5"><Details items={[['Certificate ID', <span key="id" className="font-semibold tabular-nums">{data.certificateId}</span>], ...rows]} /></div>
    </section>
  );
}
export default function Verify() {
  const { certificateId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [id, setId] = useState(certificateId ?? '');
  const query = useApi(certificateId ? `/certificates/verify/${encodeURIComponent(certificateId)}` : null, state?.manual ? { via: 'manual' } : undefined);
  useTitle('Verify a certificate');
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
      <header><h1 className="font-serif text-3xl font-semibold">Verify a certificate</h1><p className="mt-2 text-muted">Enter the certificate ID, or scan the QR code on the certificate with your phone camera.</p></header>
      {certificateId && (query.error ? <Card><ErrorState error={query.error} retry={query.reload} /></Card> : query.data && !query.loading ? <Result data={query.data} /> : <Skeleton className="h-64" />)}
      <Card>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (id.trim()) navigate(`/verify/${encodeURIComponent(id.trim())}`, { state: { manual: true } }); }}>
          <Field label={certificateId ? 'Check another certificate' : 'Certificate ID'} placeholder="CERT-2026-XXXXXXXX" required maxLength={40} autoCapitalize="characters" value={id} onChange={(e) => setId(e.target.value)} className="min-w-60 flex-1" />
          <Button type="submit">Verify</Button>
        </form>
      </Card>
    </div>
  );
}
