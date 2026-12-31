import { CircleX, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import PageBanner from '@/components/site/PageBanner';
import { Button, Card, Details, ErrorState, Field, Skeleton, TextLink } from '@/components/ui';
import { date } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE } from '@/lib/labels';

const RESULT = {
  valid: { icon: ShieldCheck, title: 'Certificate Verified Successfully', text: 'This certificate is genuine and currently valid.', box: 'border-good', head: 'bg-good-soft text-good' },
  revoked: { icon: TriangleAlert, title: 'Certificate Revoked', text: 'This certificate was issued but has since been withdrawn. It should not be accepted.', box: 'border-warn', head: 'bg-warn-soft text-warn' },
  invalid: { icon: CircleX, title: 'Certificate Not Found', text: 'No certificate has this ID. Check it for typing mistakes. If it is correct, the certificate was not issued here.', box: 'border-bad', head: 'bg-bad-soft text-bad' },
};
const MEANING = [
  ['valid', 'Valid', 'You see the student name, course, certificate type, issue date and issuer. Compare them with the certificate you were given.'],
  ['revoked', 'Revoked', 'The certificate was issued and later withdrawn. It should not be accepted.'],
  ['invalid', 'Not found', 'No certificate has that ID. Check it for typing mistakes first.'],
];
function Result({ data }) {
  const r = RESULT[data.status];
  const rows = { valid: [['Student name', data.studentName], ['Course name', data.courseName], ['Certificate type', CERT_TYPE[data.type]], ['Issue date', date(data.issueDate)], ['Issued by', data.organizationName]], revoked: [['Revoked on', date(data.revokedAt)], ['Issued by', data.organizationName]], invalid: [] }[data.status];
  return (
    <section role="status" className={`site-outcome ${r.box}`}>
      <div className={`site-outcome-head ${r.head}`}><r.icon aria-hidden /><div className="min-w-0"><h2>{r.title}</h2><p className="mt-1 text-text">{r.text}</p></div></div>
      <div className="site-outcome-body"><Details items={[['Certificate ID', <span key="id" className="font-semibold break-all tabular-nums">{data.certificateId}</span>], ...rows]} /></div>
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
    <>
      {certificateId && <meta name="robots" content="noindex" />}
      <PageBanner slim title="Verify a certificate" text="Enter the certificate ID, or scan the QR code on the certificate with your phone camera." />
      <div className="site-width site-body site-lookup">
        {certificateId && (query.error ? <Card><ErrorState error={query.error} retry={query.reload} /></Card> : query.data && !query.loading ? <Result data={query.data} /> : <Skeleton className="h-64" />)}
        <form className="site-verify" onSubmit={(e) => { e.preventDefault(); if (id.trim()) navigate(`/verify/${encodeURIComponent(id.trim())}`, { state: { manual: true } }); }}>
          <Field label={certificateId ? 'Check another certificate' : 'Certificate ID'} placeholder="CERT-2026-XXXXXXXX" required maxLength={40} autoCapitalize="characters" value={id} onChange={(e) => setId(e.target.value)} className="min-w-0 flex-1" />
          <Button type="submit">Verify</Button>
        </form>
        {!certificateId && <section className="site-meaning"><h2>What the result means</h2><ul>{MEANING.map(([key, name, text]) => { const { icon: Icon, head } = RESULT[key]; return <li key={key}><span aria-hidden className={head}><Icon /></span><h3>{name}</h3><p>{text}</p></li>; })}</ul><p className="mt-6 flex flex-wrap gap-x-6"><TextLink to="/verification" className="inline-flex min-h-11 items-center">How a check works</TextLink><TextLink to="/verification/employers" className="inline-flex min-h-11 items-center">Checking applicants</TextLink></p></section>}
      </div>
    </>
  );
}
