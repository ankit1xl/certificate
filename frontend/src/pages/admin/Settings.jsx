// featureos:table-standard-format1@1.8.2
import { BookOpen, Building2, Pencil, Plug, Plus, UserCheck, UserX } from 'lucide-react';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import SecurityCard from '@/components/SecurityCard';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Card, Checkbox, Field, FormError, Loaded, Modal, PageHeader, Tabs, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useSite } from '@/context/SiteContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useAction, useApi, useTitle, useZodForm } from '@/lib/hooks';
import { MODULES, options, STATUS } from '@/lib/labels';
import { email, optPhone, text } from '@/lib/schemas';
import BrandingCard from './BrandingCard';
import LegalCard from './LegalCard';

const optEmail = z.union([z.literal(''), email]);
const schema = z.object({ organizationName: text('Organization name', 160), supportEmail: optEmail, supportPhone: optPhone, leadNotificationEmail: optEmail, allowStudentRegistration: z.boolean(), autoIssueCertificates: z.boolean() });
function GeneralForm({ data, reload }) {
  const { can, user } = useAuth();
  const site = useSite();
  const toast = useToast();
  const manage = can('settings.manage');
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, Object.fromEntries(Object.keys(schema.shape).map((k) => [k, data[k] ?? ''])));
  const done = () => { reload(); site.reload(); };
  return (
    <div className="space-y-6">
      <Card icon={Building2} title="Organization"><form noValidate onSubmit={submit(async (v) => { toast.success((await api.put('/admin/settings', v)).message); done(); })}><fieldset disabled={!manage} className="grid gap-4 sm:grid-cols-2">
        <Field label="Organization name" className="sm:col-span-2" hint="Shown on the website and printed on new certificates" error={errors.organizationName} {...register('organizationName')} /><Field label="Support email" type="email" optional error={errors.supportEmail} {...register('supportEmail')} /><Field label="Support phone" type="tel" optional error={errors.supportPhone} {...register('supportPhone')} />
        <Field label="Send new lead alerts to" type="email" optional className="sm:col-span-2" hint="Uses the support email if empty" error={errors.leadNotificationEmail} {...register('leadNotificationEmail')} />
        <Checkbox className="sm:col-span-2" label="Let students register on the website" hint="Otherwise only staff and partners can add students" {...register('allowStudentRegistration')} /><Checkbox className="sm:col-span-2" label="Issue certificates automatically" hint="When off, staff issue each certificate after the requirements are met" {...register('autoIssueCertificates')} />
        <div className="space-y-4 sm:col-span-2"><FormError error={errors.root} />{manage && <Button type="submit" busy={isSubmitting}>Save settings</Button>}</div></fieldset></form></Card>
      <BrandingCard data={data} manage={manage} onSaved={done} />
      <LegalCard data={data} manage={manage} onSaved={done} />
      <Card icon={Plug} title="Connections"><ul className="space-y-3">{[['Razorpay payments', data.integrations.razorpay, 'Partners cannot pay online until the Razorpay keys are set on the server.'], ['Razorpay webhook', data.integrations.razorpayWebhook, 'Payments are only confirmed while the partner keeps the page open. Set the webhook secret on the server.'], ['Email', data.integrations.email, 'No emails are being sent. Set the SMTP details on the server.']].map(([n, on, t]) => <li key={n} className="flex flex-wrap items-start gap-x-3 gap-y-1"><Badge tone={on ? 'good' : 'warn'}>{on ? 'Connected' : 'Not set up'}</Badge><div className="min-w-0 flex-1"><p className="font-semibold">{n}</p>{!on && <p className="text-sm text-muted">{t}</p>}</div></li>)}</ul></Card>
      {user.role === 'super_admin' && <Card icon={BookOpen} title="API documentation"><p className="text-muted">For developers who connect another system. Only super admins can read it. Calls you try there change real data.</p><p className="mt-3"><a className="font-semibold text-primary underline underline-offset-4" href="/api/docs" target="_blank" rel="noreferrer">Open the API documentation</a></p></Card>}
    </div>
  );
}
function General() { const query = useApi('/admin/settings'); return <Loaded query={query}>{(d) => <GeneralForm key={d.updatedAt} data={d} reload={query.reload} />}</Loaded>; }

function StaffForm({ member, onClose, onSaved }) {
  const { run, busy } = useAction();
  const [name, setName] = useState(member?.name ?? '');
  const [mail, setMail] = useState('');
  const [active, setActive] = useState(member?.isActive ?? true);
  const [levels, setLevels] = useState(() => Object.fromEntries(Object.keys(MODULES).map((m) => [m, member?.permissions.includes(`${m}.manage`) ? 'manage' : member?.permissions.includes(`${m}.view`) ? 'view' : ''])));
  const [error, setError] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const permissions = Object.entries(levels).filter(([, l]) => l).map(([m, l]) => `${m}.${l}`);
    const r = await run(() => (member ? api.put(`/admin/staff/${member._id}`, { name, permissions, isActive: active }) : api.post('/admin/staff', { name, email: mail, permissions })));
    if (r.ok) { onSaved(); onClose(); } else setError(r.error);
  };
  return <Modal title={member ? `Edit ${member.name}` : 'Add staff member'} onClose={onClose}><form className="space-y-4" onSubmit={save}>
    <Field label="Name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />{!member && <Field label="Email" type="email" required value={mail} onChange={(e) => setMail(e.target.value)} hint="They get a link to set their own password" />}
    <fieldset><legend className="ui-legend mb-1 text-sm font-semibold">Access</legend><div className="divide-y divide-line">{Object.entries(MODULES).map(([m, label]) => <label key={m} className="flex items-center justify-between gap-3 py-1.5"><span>{label}</span><select value={levels[m]} onChange={(e) => setLevels({ ...levels, [m]: e.target.value })} className="ui-input h-11 w-40 rounded-md border border-field bg-surface px-2"><option value="">No access</option><option value="view">View</option><option value="manage">View and change</option></select></label>)}</div></fieldset>
    {member && <Checkbox label="Account is active" checked={active} onChange={(e) => setActive(e.target.checked)} />}<FormError error={error} /><div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>{member ? 'Save changes' : 'Add staff member'}</Button></div></form></Modal>;
}
const setActive = (isActive) => (u) => api.put(`/admin/staff/${u._id}`, { isActive });
const areas = (u) => (u.role === 'super_admin' ? 'Everything' : [...new Set(u.permissions.map((p) => MODULES[p.split('.')[0]]))].join(', ') || 'None');
function Staff() {
  const table = useRef(null);
  const [dialog, setDialog] = useState(null);
  const own = (u) => u.role === 'super_admin' && 'super admin';
  return <><DataTable ref={table} title="Staff" titleAction={<Button size="sm" icon={Plus} onClick={() => setDialog({})}>Add staff member</Button>} source="admin-staff" name="Staff" url="/admin/staff" empty={{ title: 'No staff yet' }}
    columns={[
      { key: 'name', label: 'Name', locked: true, pinned: true, fill: true, cell: (u) => <Two a={u.name} b={u.email} /> }, { key: 'email', label: 'Email', hidden: true }, { key: 'role', label: 'Role' }, { key: 'permissions', label: 'Access', cell: (u) => <span className="block min-w-48 text-sm">{areas(u)}</span> },
      { key: 'lastLoginAt', label: 'Last sign-in', type: 'datetime' }, { key: 'createdAt', label: 'Added', type: 'date', hidden: true }, { key: 'status', label: 'Status', status: STATUS.access, value: (u) => (u.isActive ? 'active' : 'inactive') },
    ]}
    rowActions={[{ key: 'edit', label: 'Edit', icon: Pencil, show: (u) => u.role !== 'super_admin', onSelect: (member) => setDialog({ member }) }]}
    bulkActions={[
      { key: 'on', label: 'Activate', icon: UserCheck, text: 'They can sign in again.', skip: (u) => own(u) || (u.isActive && 'already active'), run: setActive(true) }, { key: 'off', label: 'Deactivate', icon: UserX, text: 'They cannot sign in until you activate them again.', skip: (u) => own(u) || (!u.isActive && 'already inactive'), run: setActive(false) },
    ]} />{dialog && <StaffForm member={dialog.member} onClose={() => setDialog(null)} onSaved={() => table.current.reload()} />}</>;
}
const AREA = { Certificate: 'Certificate', CertificateTemplate: 'Certificate template', Course: 'Course', Enrollment: 'Enrollment', Exam: 'Exam', ExcelUpload: 'Upload', Lead: 'Lead', Partner: 'Partner', Payment: 'Payment', Pricing: 'Pricing', Setting: 'Setting', Student: 'Student', User: 'Staff' };
function Audit() {
  return <DataTable source="admin-audit" name="Audit log" url="/admin/audit-logs" empty={{ title: 'Nothing recorded yet' }} rowName={(a) => a.action.replaceAll(/[._]/g, ' ')}
    quickFilters={[{ name: 'entityType', label: 'Area', link: true, options: options(AREA) }, { name: 'from', label: 'From', type: 'date', link: true }, { name: 'to', label: 'To', type: 'date', link: true }]}
    columns={[
      { key: 'createdAt', label: 'When', type: 'datetime', locked: true, pinned: true }, { key: 'actorName', label: 'Who' }, { key: 'action', label: 'Action', cell: (a) => a.action.replaceAll(/[._]/g, ' ') }, { key: 'entityType', label: 'Area', options: options(AREA) }, { key: 'summary', label: 'Details', fill: true, cell: (a) => a.summary && <span className="block min-w-48 break-words">{a.summary}</span> }, { key: 'ip', label: 'IP address', hidden: true },
    ]} />;
}
export default function Settings() {
  const { can, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tabs = [can('settings.view') && ['general', 'General', General], user.role === 'super_admin' && ['staff', 'Staff', Staff], can('settings.view') && ['audit', 'Audit log', Audit], ['security', 'My security', SecurityCard]].filter(Boolean);
  const [value, , View] = tabs.find(([k]) => k === params.get('tab')) ?? tabs[0];
  useTitle('Settings');
  return <><PageHeader title="Settings" text={can('settings.view') ? 'Organization, branding, staff access and security.' : 'Your password, devices and sign-ins.'} /><Tabs label="Settings sections" value={value} onChange={(v) => setParams({ tab: v })} tabs={tabs.map(([v, label]) => ({ value: v, label }))} /><View /></>;
}
