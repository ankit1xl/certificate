// featureos:table-standard-format1@1.8.2
import { CircleCheckBig, CircleX, Eye, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import AttendanceInput from '@/components/AttendanceInput';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Card, Checkbox, Confirm, Details, Field, FormError, Loaded, Modal, PageHeader, Status, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { useAction, useApi, useTitle, useZodForm } from '@/lib/hooks';
import { CERT_TYPE, options, STATUS } from '@/lib/labels';
import { optional, optPhone, text } from '@/lib/schemas';

const schema = z.object({ name: text('Name', 120), phone: optPhone, address: optional(400) });
function Edit({ student, onClose, onSaved }) {
  const toast = useToast();
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { name: student.name, phone: student.phone ?? '', address: student.address ?? '' });
  return <Modal title="Edit student" onClose={onClose}><form noValidate className="space-y-4" onSubmit={submit(async (v) => { toast.success((await api.put(`/admin/students/${student._id}`, v)).message); onSaved(); onClose(); })}>
    <Field label="Full name" hint="Certificates already issued keep the old name until they are reissued" error={errors.name} {...register('name')} /><Field label="Phone" type="tel" optional error={errors.phone} {...register('phone')} /><Field label="Address" as="textarea" rows={2} optional error={errors.address} {...register('address')} /><FormError error={errors.root} />
    <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={isSubmitting}>Save changes</Button></div></form></Modal>;
}
function Assign({ id, onClose, onSaved }) {
  const courses = useApi('/admin/courses', { limit: 100, status: 'published' });
  const { run, busy } = useAction();
  const [courseId, setCourseId] = useState('');
  const [types, setTypes] = useState([]);
  const course = courses.data?.find((c) => c._id === courseId);
  return <Modal title="Assign course" onClose={onClose}><Loaded query={courses} rows={1}>{(list) => (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if ((await run(() => api.post(`/admin/students/${id}/enrollments`, { courseId, certificateTypes: types }))).ok) { onSaved(); onClose(); } }}>
      <Field label="Course" as="select" required placeholder="Choose a course" options={list.map((c) => ({ value: c._id, label: c.title }))} value={courseId} onChange={(e) => { setCourseId(e.target.value); setTypes([]); }} />
      {course && <fieldset><legend className="ui-legend text-sm font-semibold">Certificates included</legend>{course.certificateTypes.map((t) => <Checkbox key={t} label={CERT_TYPE[t]} checked={types.includes(t)} onChange={(e) => setTypes(e.target.checked ? [...types, t] : types.filter((x) => x !== t))} />)}{!types.length && <p className="text-sm text-muted">With nothing ticked, the student can take the course but earns no certificate.</p>}</fieldset>}
      <p className="text-sm text-muted">Access starts at once and no payment is requested.</p><div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy} disabled={!courseId}>Assign course</Button></div>
    </form>)}</Loaded></Modal>;
}
export default function StudentDetail() {
  const { id } = useParams();
  const query = useApi(`/admin/students/${id}`);
  const { can } = useAuth();
  const { run, busy } = useAction();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const manage = can('students.manage');
  const courses = useRef(null);
  const payments = useRef(null);
  // The page and its server lists show the same records, so they are refreshed together.
  const refresh = () => { query.reload(); courses.current?.reload(); payments.current?.reload(); };
  useTitle(query.data?.student.name);
  const act = async (fn, name) => { const r = await run(fn, { name }); if (r.ok) refresh(); return r.ok; };
  return <Loaded query={query}>{({ student: s, certificates, attempts, payments: orders }) => (
    <>
      <PageHeader title={s.name} text={s.email} back={{ to: '/admin/students', label: 'Students' }}>{manage && <><Button variant="secondary" onClick={() => setDialog({ type: 'edit' })}>Edit</Button><Button onClick={() => setDialog({ type: 'assign' })}>Assign course</Button></>}</PageHeader>
      <div className="space-y-6">
        <Card icon={UserRound} title="Profile" action={<Status of={STATUS.account} value={s.isActive} />}><Details items={[['Phone', s.phone], ['Address', s.address], ['Added', date(s.createdAt)]]} />
          {manage && <div className="mt-5 flex flex-wrap gap-2"><Button size="sm" variant="secondary" busy={busy === 'active'} onClick={() => act(() => api.put(`/admin/students/${id}`, { isActive: !s.isActive }), 'active')}>{s.isActive ? 'Deactivate account' : 'Activate account'}</Button><Button size="sm" variant="danger" onClick={() => setDialog({ type: 'delete' })}>Delete student</Button></div>}</Card>
        <DataTable title="Courses" name="Courses" paramPrefix="cou" ref={courses} url="/admin/enrollments" source="admin-enrollments" params={{ student: id }} empty={{ title: 'No courses assigned' }} columns={[
          { key: 'course', label: 'Course', locked: true, pinned: true, fill: true, value: (e) => e.course?.title, cell: (e) => <Two a={e.course?.title} b={e.partner?.organizationName ?? 'Assigned by staff'} /> }, { key: 'partner', label: 'Partner', hidden: true, value: (e) => e.partner?.organizationName }, { key: 'progressPercent', label: 'Progress', type: 'percent' },
          { key: 'attendancePercent', label: 'Attendance', type: 'percent', align: 'left', cell: (e) => (manage ? <AttendanceInput enrollment={e} onSaved={refresh} /> : `${e.attendancePercent}%`) },
          { key: 'certificateTypes', label: 'Certificates', type: 'enum', options: options(CERT_TYPE), sortable: false, value: (e) => e.entitlements.map((x) => x.certificateType), cell: (e) => <ul className="space-y-1.5">{e.entitlements.map((x) => { const has = certificates.some((c) => c.enrollment === e._id && c.type === x.certificateType && c.isCurrent); const key = `${e._id}${x.certificateType}`; return <li key={x.certificateType} className="flex flex-wrap items-center gap-2"><Badge tone={has ? 'good' : 'neutral'}>{CERT_TYPE[x.certificateType]}{has ? ' issued' : ''}</Badge>{!has && x.status === 'active' && e.status !== 'cancelled' && can('certificates.manage') && <Button size="sm" variant="ghost" busy={busy === key} onClick={() => act(() => api.post('/certificates/generate', { enrollmentId: e._id, type: x.certificateType }), key)}>Issue</Button>}</li>; })}</ul> },
          { key: 'createdAt', label: 'Enrolled', type: 'date', hidden: true }, { key: 'status', label: 'Status', status: STATUS.enrollment },
        ]} rowActions={manage ? [
          { key: 'complete', label: 'Mark complete', icon: CircleCheckBig, show: (e) => e.status === 'active', onSelect: (e) => setDialog({ type: 'complete', e }) }, { key: 'cancel', label: 'End access', icon: CircleX, danger: true, show: (e) => ['active', 'completed'].includes(e.status), onSelect: (e) => setDialog({ type: 'cancel', e }) },
        ] : []} />
        <DataTable key={certificates.length} title="Certificates" name="Certificates" paramPrefix="cer" defaultLimit={10} empty={{ title: 'No certificates yet' }} {...(can('certificates.view') ? { url: '/admin/certificates', source: 'admin-certificates', params: { student: id } } : { rows: certificates })} rowName={(c) => c.certificateId} columns={[
          { key: 'certificateId', label: 'Certificate ID', locked: true, pinned: true, fill: true, cell: (c) => <Two a={c.certificateId} b={c.courseName} to={`/admin/certificates/${c._id}`} /> }, { key: 'courseName', label: 'Course', hidden: true }, { key: 'type', label: 'Type', options: options(CERT_TYPE) }, { key: 'issueDate', label: 'Issued', type: 'date' }, { key: 'status', label: 'Status', status: STATUS.certificate },
        ]} rowActions={[{ key: 'view', label: 'View certificate', icon: Eye, show: () => can('certificates.view'), onSelect: (c) => navigate(`/admin/certificates/${c._id}`) }]} />
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <DataTable title="Exam results" name="Exam results" paramPrefix="exa" defaultLimit={10} rows={attempts} source={can('exams.view') ? 'admin-exam-results' : undefined} params={{ student: id }} empty={{ title: 'No exams taken' }} rowName={(a) => `${a.exam?.title}, attempt ${a.attemptNumber}`} columns={[
            { key: 'exam', label: 'Exam', locked: true, fill: true, value: (a) => a.exam?.title, cell: (a) => <Two a={a.exam?.title} b={`Attempt ${a.attemptNumber}, ${date(a.startedAt)}`} /> }, { key: 'attemptNumber', label: 'Attempt', type: 'number', hidden: true }, { key: 'submittedAt', label: 'Finished', type: 'datetime', hidden: true }, { key: 'percentage', label: 'Score', type: 'percent' },
            { key: 'passed', label: 'Result', type: 'boolean', status: STATUS.result, cell: (a) => (a.status === 'in_progress' ? <Badge tone="info">In progress</Badge> : <Status of={STATUS.result} value={a.passed} />) },
          ]} />
          <DataTable title="Payment history" name="Payment history" paramPrefix="pay" ref={payments} defaultLimit={10} {...(can('payments.view') ? { url: '/admin/payments', source: 'admin-payments', params: { student: id } } : { rows: orders })} empty={{ title: 'No payments', text: 'Orders that include this student are listed here.' }} columns={[
            { key: 'orderRef', label: 'Order', locked: true, fill: true, cell: (p) => <Two a={p.orderRef} b={date(p.createdAt)} to={can('payments.view') ? `/admin/payments/${p._id}` : undefined} /> }, { key: 'createdAt', label: 'Date', type: 'date', hidden: true }, { key: 'amount', label: 'Order total', type: 'money' }, { key: 'status', label: 'Status', status: STATUS.payment },
          ]} rowActions={can('payments.view') ? [{ key: 'view', label: 'View payment', icon: Eye, onSelect: (p) => navigate(`/admin/payments/${p._id}`) }] : []} />
        </div>
      </div>
      {dialog?.type === 'edit' && <Edit student={s} onClose={() => setDialog(null)} onSaved={query.reload} />}
      {dialog?.type === 'assign' && <Assign id={id} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.type === 'delete' && <Confirm danger title={`Delete ${s.name}?`} text="They lose access at once. Certificates already issued stay valid and can still be verified." action="Delete student" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { const r = await run(() => api.delete(`/admin/students/${id}`)); if (r.ok) navigate('/admin/students'); return false; }} />}
      {dialog?.type === 'complete' && <Confirm title={`Mark ${dialog.e.course.title} complete?`} text="Use this when the course was finished outside the platform. Any certificate the student now qualifies for is issued automatically." action="Mark complete" busy={busy} onClose={() => setDialog(null)} onConfirm={() => act(() => api.put(`/admin/enrollments/${dialog.e._id}`, { markComplete: true }))} />}
      {dialog?.type === 'cancel' && <Confirm danger title={`End access to ${dialog.e.course.title}?`} text="The student can no longer open the course or earn new certificates from it. You can assign it again later." action="End access" busy={busy} onClose={() => setDialog(null)} onConfirm={() => act(() => api.put(`/admin/enrollments/${dialog.e._id}`, { cancel: true }))} />}
    </>
  )}</Loaded>;
}
