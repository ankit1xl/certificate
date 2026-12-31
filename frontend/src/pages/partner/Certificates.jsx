// featureos:table-standard-format1@1.8.2
import { Download, FileArchive, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DataTable from '@/components/table/DataTable';
import { Button, PageHeader, Two } from '@/components/ui';
import { download } from '@/lib/api';
import { useAction, useTitle } from '@/lib/hooks';
import { CERT_TYPE, options, STATUS } from '@/lib/labels';

export default function Certificates() {
  const navigate = useNavigate();
  const { run, busy } = useAction();
  useTitle('Certificates');
  return <><PageHeader title="Certificates" /><DataTable source="partner-certificates" name="Certificates" url="/partners/certificates" empty={{ title: 'No certificates yet', text: 'Certificates appear once your students meet the course requirements.' }}
    quickFilters={[{ name: 'type', label: 'Type', link: true, options: options(CERT_TYPE) }, { name: 'status', label: 'Status', link: true, options: options(STATUS.certificate) }, { name: 'from', label: 'Issued from', type: 'date', link: true }, { name: 'to', label: 'Issued to', type: 'date', link: true }]}
    actions={({ query, total }) => total > 0 && <Button variant="secondary" icon={FileArchive} className="h-[var(--control-h,2.75rem)] min-h-0!" busy={busy === 'all'} onClick={() => run(() => download('/partners/certificates/download-all', 'certificates.zip', query), { name: 'all' })}>Download all as ZIP</Button>}
    columns={[
      { key: 'studentName', label: 'Student', locked: true, pinned: true, fill: true, cell: (c) => <Two a={c.studentName} b={c.courseName} /> }, { key: 'courseName', label: 'Course', hidden: true }, { key: 'certificateId', label: 'Certificate ID', cell: (c) => <Two a={c.certificateId} to={`/verify/${c.certificateId}`} /> }, { key: 'type', label: 'Type', options: options(CERT_TYPE) }, { key: 'issueDate', label: 'Issued', type: 'date' },
      { key: 'status', label: 'Status', status: STATUS.certificate }, { key: 'revokedAt', label: 'Revoked on', type: 'date', hidden: true }, { key: 'revokedReason', label: 'Revocation reason', hidden: true },
    ]}
    rowName={(c) => c.certificateId}
    rowActions={[
      { key: 'pdf', label: 'Download PDF', icon: Download, show: (c) => c.status === 'valid', onSelect: (c) => run(() => download(`/certificates/${c._id}/download`, `${c.certificateId}.pdf`), { name: c._id }) }, { key: 'verify', label: 'Open verification page', icon: ShieldCheck, onSelect: (c) => navigate(`/verify/${c.certificateId}`) },
    ]} /></>;
}
