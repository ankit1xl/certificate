// featureos:table-standard-format1@1.8.2
import { Eye, Plus, UserCheck, UserX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import DataTable from '@/components/table/DataTable';
import { Button, Field, FormError, Modal, PageHeader, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useAction, useApi, useTitle, useZodForm } from '@/lib/hooks';
import { options, STATUS } from '@/lib/labels';
import { email, optional, optPhone, text } from '@/lib/schemas';

const schema = z.object({ name: text('Name', 120), email, phone: optPhone, address: optional(400) });
const SOURCE = { admin: 'Added by staff', partner: 'Partner upload', self: 'Self-registered' };
function Create({ onClose }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { name: '', email: '', phone: '', address: '' });
  return (
    <Modal title="Add student" onClose={onClose}><form noValidate className="space-y-4" onSubmit={submit(async (v) => { const r = await api.post('/admin/students', v); toast.success(r.message); navigate(`/admin/students/${r.data._id}`); })}>
      <Field label="Full name" hint="Printed on certificates" error={errors.name} {...register('name')} /><Field label="Email" type="email" error={errors.email} {...register('email')} /><Field label="Phone" type="tel" optional error={errors.phone} {...register('phone')} /><Field label="Address" as="textarea" rows={2} optional error={errors.address} {...register('address')} />
      <FormError error={errors.root} /><div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={isSubmitting}>Add student</Button></div>
    </form></Modal>
  );
}
const setActive = (isActive) => (s) => api.put(`/admin/students/${s._id}`, { isActive });
export default function Students() {
  const table = useRef(null);
  const navigate = useNavigate();
  const { can } = useAuth();
  const { run } = useAction();
  const courses = useApi(can('courses.view') ? '/admin/courses' : null, { limit: 100 });
  const partners = useApi(can('partners.view') ? '/admin/partners' : null, { limit: 100 });
  const [adding, setAdding] = useState(false);
  const manage = can('students.manage');
  useTitle('Students');
  const change = (isActive) => async (s) => { if ((await run(() => setActive(isActive)(s), { success: `${s.name} ${isActive ? 'activated' : 'deactivated'}` })).ok) table.current.reload(); };
  return (
    <><PageHeader title="Students" text="Student accounts, with their courses and certificates.">{manage && <Button icon={Plus} onClick={() => setAdding(true)}>Add student</Button>}</PageHeader>
      <DataTable ref={table} source="admin-students" name="Students" url="/admin/students" empty={{ title: 'No students yet', text: 'Add one here, or let partners upload them.' }}
        quickFilters={[
          { name: 'course', label: 'Enrolled in', options: (courses.data ?? []).map((c) => ({ value: c._id, label: c.title })) }, { name: 'partner', label: 'Added by partner', options: (partners.data ?? []).map((p) => ({ value: p._id, label: p.organizationName })) },
          { name: 'status', label: 'Status', link: true, options: options(STATUS.access) }, { name: 'source', label: 'Source', link: true, options: options(SOURCE) }, { name: 'from', label: 'Added from', type: 'date', link: true }, { name: 'to', label: 'Added to', type: 'date', link: true },
        ]}
        columns={[
          { key: 'name', label: 'Student', locked: true, pinned: true, fill: true, cell: (s) => <Two a={s.name} b={s.email} to={`/admin/students/${s._id}`} /> }, { key: 'email', label: 'Email', hidden: true }, { key: 'phone', label: 'Phone' }, { key: 'address', label: 'Address', hidden: true },
          { key: 'source', label: 'Source', options: options(SOURCE) }, { key: 'createdAt', label: 'Added', type: 'date' }, { key: 'status', label: 'Status', status: STATUS.access, value: (s) => (s.isActive ? 'active' : 'inactive') },
        ]}
        rowActions={[
          { key: 'view', label: 'View student', icon: Eye, onSelect: (s) => navigate(`/admin/students/${s._id}`) },
          { key: 'on', label: 'Activate account', icon: UserCheck, show: (s) => manage && !s.isActive, onSelect: change(true) }, { key: 'off', label: 'Deactivate account', icon: UserX, show: (s) => manage && s.isActive, onSelect: change(false) },
        ]}
        bulkActions={manage ? [
          { key: 'on', label: 'Activate', icon: UserCheck, text: 'They can sign in again.', skip: (s) => s.isActive && 'already active', run: setActive(true) },
          { key: 'off', label: 'Deactivate', icon: UserX, text: 'They cannot sign in until you activate them again. Certificates stay valid.', skip: (s) => !s.isActive && 'already inactive', run: setActive(false) },
        ] : []} />
      {adding && <Create onClose={() => setAdding(false)} />}</>
  );
}
