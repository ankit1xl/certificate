import { Download, ExternalLink } from 'lucide-react';
import { Button, Details, Status, TextLink } from '@/components/ui';
import { download } from '@/lib/api';
import { date } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

export default function CertificateCard({ cert }) {
  const { run, busy } = useAction();
  const valid = cert.status === 'valid';
  return (
    <article className="rounded-lg border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3"><div><h2 className="font-serif text-xl font-semibold">{cert.courseName}</h2><p className="text-muted">{CERT_TYPE[cert.type]} certificate</p></div><Status of={STATUS.certificate} value={cert.status} /></div>
      <div className="my-4"><Details items={[['Certificate ID', cert.certificateId], ['Issued', date(cert.issueDate)]]} /></div>
      {valid ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={Download} busy={busy} onClick={() => run(() => download(`/certificates/${cert._id}/download`, `${cert.certificateId}.pdf`))}>Download PDF</Button>
          <Button size="sm" variant="secondary" icon={ExternalLink} href={cert.linkedInShareUrl}>Share on LinkedIn</Button>
          <Button size="sm" variant="secondary" icon={ExternalLink} href={cert.linkedInProfileUrl}>Add to LinkedIn profile</Button>
        </div>
      ) : <p className="text-sm text-muted">This certificate is no longer valid. Contact support if you have questions.</p>}
      <p className="mt-3 text-sm"><TextLink to={`/verify/${cert.certificateId}`}>Open verification page</TextLink></p>
    </article>
  );
}
