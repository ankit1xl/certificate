// featureos:table-standard-format1@1.8.2
import { Award, Building2, CircleCheckBig, Clock, Eye, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import DataTable from '@/components/table/DataTable';
import { Button, Card, Confirm, Details, Field, FormError, Loaded, Modal, PageHeader, Stat, StatStrip, Status, TextLink, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { date, money, number } from '@/lib/format';
import { useAction, useApi, useTitle, useZodForm } from '@/lib/hooks';
import { CERT_TYPE, options, PURPOSE, STATUS } from '@/lib/labels';
import { gst, phone, text } from '@/lib/schemas';
import PartnerDocuments from './PartnerDocuments';

const schema = z.object({ organizationName: text('Organization name', 160), organizationType: text('Organization type', 80), contactPerson: text('Contact person', 120), phone, address: text('Address'), country: z.string(), gstNumber: gst });
function Edit({ partner: p, onClose, onSaved }) {
  const toast = useToast();
  const countries = useApi('/partners/document-rules').data?.countries ?? [];
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, Object.fromEntries(['organizationName', 'organizationType', 'contactPerson', 'phone', 'address', 'country', 'gstNumber'].map((k) => [k, p[k] ?? ''])));
  return <Modal title="Edit partner" onClose={onClose}><form noValidate className="space-y-4" onSubmit={submit(async (v) => { toast.success((await api.put(`/admin/partners/${p._id}`, { ...v, country: v.country || undefined })).message); onSaved(); onClose(); })}>
    <Field label="Organization name" error={errors.organizationName} {...register('organizationName')} /><Field label="Organization type" error={errors.organizationType} {...register('organizationType')} /><Field label="Contact person" error={errors.contactPerson} {...register('contactPerson')} /><Field label="Phone" type="tel" error={errors.phone} {...register('phone')} /><Field label="Address" as="textarea" rows={2} error={errors.address} {...register('address')} />{countries.length > 0 && <Field label="Country" as="select" placeholder="Choose one" options={countries.map((c) => ({ value: c.code, label: c.name }))} error={errors.country} {...register('country')} />}<Field label="GST number" optional error={errors.gstNumber} {...register('gstNumber')} />
    <FormError error={errors.root} /><div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={isSubmitting}>Save changes</Button></div></form></Modal>;
}
const CHANGE = {
  active: { title: 'Approve', text: 'They can sign in and upload students. If a registration fee is set, an order for it is created.', action: 'Approve partner' },
  rejected: { title: 'Reject', text: 'The applicant is told by email. They cannot sign in.', action: 'Reject application', danger: true, reasonLabel: 'Reason (sent to the applicant)' },
  inactive: { title: 'Deactivate', text: 'They are signed out and lose access until you activate them again. Their students keep access.', action: 'Deactivate partner', danger: true, reasonLabel: 'Reason (internal)' },
};
export default function PartnerDetail() {
  const { id } = useParams();
  const query = useApi(`/admin/partners/${id}`);
  const { can } = useAuth();
  const { run, busy } = useAction();
  const [dialog, setDialog] = useState(null);
  const navigate = useNavigate();
  const manage = can('partners.manage');
  useTitle(query.data?.partner.organizationName);
  return <Loaded query={query}>{({ partner: p, documentRules, totals: t, payments, activity, enrollments, certificates }) => (
    <>
      <PageHeader title={p.organizationName} text={p.organizationType} back={{ to: '/admin/partners', label: 'Partners' }}>
        {manage && <><Button variant="secondary" onClick={() => setDialog('edit')}>Edit</Button>{p.status === 'pending' && <Button variant="danger" onClick={() => setDialog('rejected')}>Reject</Button>}{p.status === 'active' ? <Button variant="danger" onClick={() => setDialog('inactive')}>Deactivate</Button> : <Button onClick={() => setDialog('active')}>{p.status === 'inactive' ? 'Activate' : 'Approve'}</Button>}</>}
      </PageHeader>
      <StatStrip className="grid-cols-2 lg:grid-cols-4"><Stat icon={Users} label="Students" value={number(t.students)} to={`/admin/students?partner=${id}`} /><Stat icon={Award} label="Certificates" value={number(t.certificates)} to={`/admin/certificates?partner=${id}`} /><Stat icon={Clock} label="Pending payments" value={money(t.pendingPayments.amount)} note={`${t.pendingPayments.count} orders`} to={`/admin/payments?partner=${id}`} /><Stat icon={CircleCheckBig} label="Completed payments" value={money(t.completedPayments.amount)} note={`${t.completedPayments.count} orders`} to={`/admin/payments?partner=${id}&status=successful`} /></StatStrip>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card icon={Building2} title="Details" action={<Status of={STATUS.partner} value={p.status} />}><Details items={[['Contact person', p.contactPerson], ['Email', p.email], ['Phone', p.phone], ['Country', p.countryName], p.gstNumber && ['GST number', p.gstNumber], ['Address', p.address], ['Applied', date(p.createdAt)], p.statusReason && ['Reason', p.statusReason]]} />{can('pricing.view') && <p className="mt-5"><TextLink to={`/admin/pricing?partner=${id}`}>Special prices for this partner</TextLink></p>}</Card>
        <PartnerDocuments partner={p} rules={documentRules} manage={manage} onSaved={query.reload} />
        <DataTable title="Payments" name="Payments" paramPrefix="pay" defaultLimit={10} empty={{ title: 'No payments yet' }} {...(can('payments.view') ? { url: '/admin/payments', source: 'admin-payments', params: { partner: id } } : { rows: payments })} columns={[
          { key: 'orderRef', label: 'Order', locked: true, fill: true, cell: (x) => <Two a={x.orderRef} b={PURPOSE[x.purpose]} to={can('payments.view') ? `/admin/payments/${x._id}` : undefined} /> }, { key: 'purpose', label: 'For', options: options(PURPOSE), hidden: true }, { key: 'createdAt', label: 'Date', type: 'date', hidden: true }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'status', label: 'Status', status: STATUS.payment },
        ]} rowActions={can('payments.view') ? [{ key: 'view', label: 'View payment', icon: Eye, onSelect: (x) => navigate(`/admin/payments/${x._id}`) }] : []} />
        <DataTable title={can('students.view') ? 'Students' : 'Latest students'} name="Students" paramPrefix="stu" defaultLimit={10} titleAction={can('students.view') && <TextLink to={`/admin/students?partner=${id}`}>All students</TextLink>} {...(can('students.view') ? { url: '/admin/enrollments', source: 'admin-enrollments', params: { partner: id } } : { rows: enrollments })} empty={{ title: 'No students yet' }} columns={[
          { key: 'student', label: 'Student', locked: true, fill: true, value: (e) => e.student?.name, cell: (e) => <Two a={e.student?.name ?? 'Deleted student'} b={e.course?.title} to={e.student && can('students.view') ? `/admin/students/${e.student._id}` : undefined} /> }, { key: 'email', label: 'Email', hidden: true, value: (e) => e.student?.email }, { key: 'course', label: 'Course', hidden: true, value: (e) => e.course?.title }, { key: 'createdAt', label: 'Added', type: 'date', hidden: true }, { key: 'status', label: 'Status', status: STATUS.enrollment },
        ]} rowActions={can('students.view') ? [{ key: 'view', label: 'View student', icon: Eye, show: (e) => e.student, onSelect: (e) => navigate(`/admin/students/${e.student._id}`) }] : []} />
        <DataTable title="Certificates" name="Certificates" paramPrefix="cer" defaultLimit={10} empty={{ title: 'No certificates yet' }} {...(can('certificates.view') ? { url: '/admin/certificates', source: 'admin-certificates', params: { partner: id } } : { rows: certificates })} rowName={(c) => c.certificateId} columns={[
          { key: 'studentName', label: 'Student', locked: true, fill: true, cell: (c) => <Two a={c.studentName} b={c.certificateId} to={can('certificates.view') ? `/admin/certificates/${c._id}` : undefined} /> }, { key: 'certificateId', label: 'Certificate ID', hidden: true }, { key: 'courseName', label: 'Course', hidden: true }, { key: 'type', label: 'Type', options: options(CERT_TYPE) }, { key: 'issueDate', label: 'Issued', type: 'date', hidden: true }, { key: 'status', label: 'Status', status: STATUS.certificate },
        ]} rowActions={can('certificates.view') ? [{ key: 'view', label: 'View certificate', icon: Eye, onSelect: (c) => navigate(`/admin/certificates/${c._id}`) }] : []} />
        <DataTable title="Uploads" name="Uploads" paramPrefix="upl" defaultLimit={10} url="/admin/uploads" source="admin-uploads" params={{ partner: id }} empty={{ title: 'No uploads yet' }} columns={[
          { key: 'originalName', label: 'File', locked: true, fill: true }, { key: 'createdAt', label: 'Uploaded', type: 'date' }, { key: 'importedRows', label: 'Imported', type: 'number' }, { key: 'status', label: 'Status', status: STATUS.upload },
        ]} />
        <DataTable title={can('settings.view') ? 'Activity' : 'Latest activity'} name="Activity" paramPrefix="act" defaultLimit={10} {...(can('settings.view') ? { url: '/admin/audit-logs', source: 'admin-audit', params: { partner: id } } : { rows: activity })} empty={{ title: 'No activity yet' }} columns={[
          { key: 'action', label: 'Action', locked: true, fill: true, value: (a) => a.action.replaceAll(/[._]/g, ' ') }, { key: 'summary', label: 'Details' }, { key: 'actorName', label: 'Who' }, { key: 'createdAt', label: 'When', type: 'datetime' },
        ]} />
      </div>
      {dialog === 'edit' && <Edit partner={p} onClose={() => setDialog(null)} onSaved={query.reload} />}
      {CHANGE[dialog] && <Confirm {...CHANGE[dialog]} title={`${CHANGE[dialog].title} ${p.organizationName}?`} busy={busy} onClose={() => setDialog(null)} onConfirm={async (reason) => { const r = await run(() => api.post(`/admin/partners/${id}/status`, { status: dialog, reason: reason || undefined })); if (r.ok) query.reload(); return r.ok; }} />}
    </>
  )}</Loaded>;
}
