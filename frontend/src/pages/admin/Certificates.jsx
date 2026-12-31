// featureos:table-standard-format1@1.8.2
import { Download, Eye, ShieldCheck } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import DataTable from '@/components/table/DataTable';
import TemplateEditor from '@/components/certificate/TemplateEditor';
import { Button, Card, Confirm, Loaded, PageHeader, Tabs, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { download } from '@/lib/api';
import { device } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, options, STATUS } from '@/lib/labels';

const named = (query, label) => (query.data ?? []).map((x) => ({ value: x._id, label: x[label] }));
function Issued() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const courses = useApi(can('courses.view') ? '/admin/courses' : null, { limit: 100 });
  const partners = useApi(can('partners.view') ? '/admin/partners' : null, { limit: 100 });
  const { run } = useAction();
  return <DataTable source="admin-certificates" name="Certificates" url="/admin/certificates" empty={{ title: 'No certificates issued yet', text: 'They are created when students meet a course\'s requirements.' }}
    quickFilters={[
      { name: 'course', label: 'Course', link: true, options: named(courses, 'title') }, { name: 'partner', label: 'Partner', link: true, options: named(partners, 'organizationName') }, { name: 'student', label: 'Student', link: true }, { name: 'type', label: 'Type', link: true, options: options(CERT_TYPE) },
      { name: 'status', label: 'Status', link: true, options: options(STATUS.certificate) }, { name: 'from', label: 'Issued from', type: 'date', link: true }, { name: 'to', label: 'Issued to', type: 'date', link: true },
    ]}
    columns={[
      { key: 'studentName', label: 'Student', locked: true, pinned: true, fill: true, cell: (c) => <Two a={c.studentName} b={c.courseName} /> }, { key: 'courseName', label: 'Course', hidden: true }, { key: 'certificateId', label: 'Certificate ID', width: '14rem', cell: (c) => <Two a={c.certificateId} b={c.partner?.organizationName} to={`/admin/certificates/${c._id}`} /> },
      { key: 'partner', label: 'Partner', hidden: true, value: (c) => c.partner?.organizationName }, { key: 'type', label: 'Type', options: options(CERT_TYPE) }, { key: 'issueDate', label: 'Issued', type: 'date' }, { key: 'source', label: 'How it was issued', hidden: true }, { key: 'status', label: 'Status', status: STATUS.certificate },
      { key: 'revokedAt', label: 'Revoked on', type: 'date', hidden: true }, { key: 'revokedReason', label: 'Revocation reason', hidden: true },
    ]}
    rowName={(c) => c.certificateId}
    rowActions={[
      { key: 'view', label: 'View certificate', icon: Eye, onSelect: (c) => navigate(`/admin/certificates/${c._id}`) }, { key: 'pdf', label: 'Download PDF', icon: Download, onSelect: (c) => run(() => download(`/certificates/${c._id}/download`, `${c.certificateId}.pdf`), { name: c._id }) },
      { key: 'verify', label: 'Open verification page', icon: ShieldCheck, onSelect: (c) => navigate(`/verify/${c.certificateId}`) },
    ]} />;
}
function Checks() {
  const navigate = useNavigate();
  return <DataTable source="admin-verifications" name="Verification log" url="/admin/certificates/verifications" empty={{ title: 'Nobody has verified a certificate yet' }}
    quickFilters={[{ name: 'result', label: 'Result', link: true, options: options(STATUS.certificate) }, { name: 'certificate', label: 'Certificate', link: true }, { name: 'from', label: 'From', type: 'date', link: true }, { name: 'to', label: 'To', type: 'date', link: true }]}
    columns={[
      { key: 'queriedId', label: 'ID entered', locked: true, pinned: true, fill: true, cell: (v) => <Two a={v.queriedId} to={v.certificate ? `/admin/certificates/${v.certificate}` : undefined} /> }, { key: 'result', label: 'Result', status: STATUS.certificate }, { key: 'method', label: 'How' },
      { key: 'userAgent', label: 'Device', cell: (v) => device(v.userAgent) }, { key: 'createdAt', label: 'When', type: 'datetime' },
    ]}
    rowActions={[{ key: 'view', label: 'View certificate', icon: Eye, show: (v) => v.certificate, onSelect: (v) => navigate(`/admin/certificates/${v.certificate}`) }]} />;
}
function Templates() {
  const query = useApi('/admin/certificate-templates');
  const { can } = useAuth();
  const [type, setType] = useState('completion');
  const [dirty, setDirty] = useState(false);
  const [next, setNext] = useState(null); // asked for while there are unsaved changes
  return <Loaded query={query}>{(list) => { const t = list.find((x) => x.type === type); return <><div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Certificate type">{options(CERT_TYPE).map((o) => <Button key={o.value} size="sm" variant={o.value === type ? 'primary' : 'secondary'} aria-pressed={o.value === type} onClick={() => { if (dirty && o.value !== type) setNext(o.value); else setType(o.value); }}>{o.label}</Button>)}</div><TemplateEditor key={`${type}${t.updatedAt}`} template={t} canManage={can('certificates.manage')} onSaved={query.reload} onDirty={setDirty} />{next && <Confirm title="Leave without saving?" text="The changes to this certificate are not saved yet." action="Leave without saving" danger onConfirm={() => { setType(next); setNext(null); }} onClose={() => setNext(null)} />}</>; }}</Loaded>;
}
export default function Certificates() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'issued';
  const View = { issued: Issued, templates: Templates, log: Checks }[tab] ?? Card;
  useTitle('Certificates');
  return <><PageHeader title="Certificates" text="Issued certificates, templates and verification checks." /><Tabs label="Certificate sections" value={tab} onChange={(v) => setParams(v === 'issued' ? {} : { tab: v })} tabs={[{ value: 'issued', label: 'Issued' }, { value: 'templates', label: 'Templates' }, { value: 'log', label: 'Verification log' }]} /><View /></>;
}
