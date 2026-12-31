// featureos:table-standard-format1@1.8.2
import { CirclePause, CirclePlay, History as HistoryIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import DataTable from '@/components/table/DataTable';
import { Button, Checkbox, Confirm, Field, FormError, Modal, PageHeader, Two } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { inputDate, money } from '@/lib/format';
import { useAction, useApi, useTitle, useZodForm } from '@/lib/hooks';
import { CERT_TYPE, options, PRICE_KIND, STATUS } from '@/lib/labels';
import { numeric, text, whole } from '@/lib/schemas';

const HINT = {
  course_fee: 'Charged once per student for each course.', certificate_fee: 'Charged for each certificate.', per_student: 'Added to every row of an upload, for each student and certificate.', bulk_upload_fee: 'Charged once per upload.', service_charge: 'Added once per order.',
  partner_registration: 'Requested when a partner is approved.', discount: 'If several apply, the one that saves the most is used.', tax: 'Added to the whole order after discounts.',
};
const ORDER_LEVEL = ['bulk_upload_fee', 'service_charge', 'partner_registration', 'tax'];
const FLEX = ['discount', 'service_charge'];
const schema = z.object({ name: text('Name', 120), kind: z.string(), valueType: z.string(), value: numeric('Amount'), course: z.string(), certificateType: z.string(), partner: z.string(), minQuantity: whole('Quantity', 1, 1e6), effectiveFrom: z.string().min(1, 'Choose a start date'), effectiveTo: z.string(), isActive: z.boolean() })
  .refine((v) => v.valueType !== 'percent' || v.value <= 100, { path: ['value'], message: 'A percentage cannot be more than 100' }).refine((v) => !v.effectiveTo || v.effectiveTo > v.effectiveFrom, { path: ['effectiveTo'], message: 'The end date must be after the start date' });
const show = (r) => (r.valueType === 'percent' ? `${r.value}%` : money(Math.round(r.value * 100)));

function RuleForm({ rule, partnerId, onClose, onSaved }) {
  const { can } = useAuth();
  const toast = useToast();
  const courses = useApi(can('courses.view') ? '/admin/courses' : null, { limit: 100 });
  const partners = useApi(can('partners.view') ? '/admin/partners' : null, { limit: 100, status: 'active' });
  const from = rule ? inputDate(rule.effectiveFrom) : inputDate(new Date());
  const { register, submit, control, formState: { errors, isSubmitting } } = useZodForm(schema, { name: rule?.name ?? '', kind: rule?.kind ?? 'certificate_fee', valueType: rule?.valueType ?? 'flat', value: rule?.value ?? '', course: rule?.course?._id ?? '', certificateType: rule?.certificateType ?? '', partner: rule?.partner?._id ?? partnerId ?? '', minQuantity: rule?.minQuantity ?? 1, effectiveFrom: from, effectiveTo: inputDate(rule?.effectiveTo), isActive: rule?.isActive ?? true });
  const [kind, chosen] = useWatch({ control, name: ['kind', 'valueType'] });
  const valueType = FLEX.includes(kind) ? chosen : kind === 'tax' ? 'percent' : 'flat';
  const withCurrent = (list, current, label) => { const all = (list ?? []).map((x) => ({ value: x._id, label: x[label] })); return current && !all.some((o) => o.value === current._id) ? [...all, { value: current._id, label: current[label] }] : all; };
  const save = submit(async (v) => {
    const whole = ORDER_LEVEL.includes(v.kind);
    // An untouched start date keeps its exact time; "today" means from now.
    const body = { ...v, valueType, course: whole ? null : v.course || null, certificateType: whole ? null : v.certificateType || null, partner: v.partner || null, effectiveTo: v.effectiveTo ? new Date(`${v.effectiveTo}T23:59:59`).toISOString() : null };
    if (v.effectiveFrom === from) { if (rule) delete body.effectiveFrom; else body.effectiveFrom = new Date().toISOString(); } else body.effectiveFrom = new Date(`${v.effectiveFrom}T00:00:00`).toISOString();
    toast.success((rule ? await api.put(`/admin/pricing/${rule._id}`, body) : await api.post('/admin/pricing', body)).message);
    onSaved(); onClose();
  });
  return (
    <Modal wide title={rule ? 'Edit price' : 'Add price'} onClose={onClose}><form noValidate onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <Field label="Kind" as="select" options={options(PRICE_KIND).filter((o) => !rule || o.value === rule.kind)} hint={HINT[kind]} {...register('kind')} /><Field label="Name" hint="Shown on the partner's price breakdown" error={errors.name} {...register('name')} />
      {FLEX.includes(kind) && <Field label="Calculated as" as="select" options={[{ value: 'flat', label: 'Fixed amount' }, { value: 'percent', label: 'Percentage' }]} {...register('valueType')} />}<Field label={valueType === 'percent' ? 'Percentage' : 'Amount in rupees'} type="number" min={0} step="0.01" inputMode="decimal" error={errors.value} {...register('value')} />
      {!ORDER_LEVEL.includes(kind) && <><Field label="Course" as="select" placeholder="All courses" options={withCurrent(courses.data, rule?.course, 'title')} {...register('course')} /><Field label="Certificate type" as="select" placeholder="All types" options={options(CERT_TYPE)} {...register('certificateType')} /></>}
      <Field label="Partner" as="select" placeholder="All partners" options={withCurrent(partners.data, rule?.partner, 'organizationName')} hint="A partner's own price replaces the general one" {...register('partner')} />
      {kind !== 'partner_registration' && <Field label="From this many rows" type="number" min={1} hint="Applies to uploads with at least this many rows" error={errors.minQuantity} {...register('minQuantity')} />}
      <Field label="Starts" type="date" error={errors.effectiveFrom} {...register('effectiveFrom')} /><Field label="Ends" type="date" optional error={errors.effectiveTo} {...register('effectiveTo')} /><Checkbox label="Active" {...register('isActive')} />
      <div className="space-y-4 sm:col-span-2"><FormError error={errors.root} />{rule && <p className="text-sm text-muted">Orders that already exist keep their old price.</p>}<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={isSubmitting}>{rule ? 'Save price' : 'Add price'}</Button></div></div>
    </form></Modal>
  );
}
const CHANGE = { created: 'Added', updated: 'Changed', deleted: 'Deleted' };
function History({ rule, onClose }) {
  return <Modal wide title={`Price history: ${rule.name}`} onClose={onClose}><DataTable memory name="Price history" url={`/admin/pricing/${rule._id}/history`} source="admin-price-history" params={{ price: rule._id }} defaultLimit={10} columns={[
    { key: 'createdAt', label: 'When', type: 'datetime', locked: true }, { key: 'changedBy', label: 'Who', value: (h) => h.changedBy?.name }, { key: 'change', label: 'Change', options: options(CHANGE) }, { key: 'price', label: 'Price', type: 'number', value: (h) => h.snapshot.value, cell: (h) => show(h.snapshot) }, { key: 'active', label: 'Active', type: 'boolean', value: (h) => h.snapshot.isActive, cell: (h) => (h.snapshot.isActive ? 'Yes' : 'No') },
  ]} /></Modal>;
}
const stateOf = (r) => { const now = new Date(); if (!r.isActive) return 'off'; if (new Date(r.effectiveFrom) > now) return 'scheduled'; return r.effectiveTo && new Date(r.effectiveTo) <= now ? 'ended' : 'live'; };
const turn = (isActive) => (r) => api.put(`/admin/pricing/${r._id}`, { isActive });
export default function Pricing() {
  const table = useRef(null);
  const [params] = useSearchParams();
  const { can } = useAuth();
  const { run, busy } = useAction();
  const partners = useApi(can('partners.view') ? '/admin/partners' : null, { limit: 100 });
  const [dialog, setDialog] = useState(null);
  const manage = can('pricing.manage');
  const reload = () => table.current.reload();
  useTitle('Pricing & Fees');
  return (
    <><PageHeader title="Pricing & Fees" text="Changes apply to new orders straight away. The most specific price wins: partner first, then course, then certificate type.">{manage && <Button icon={Plus} onClick={() => setDialog({ type: 'form' })}>Add price</Button>}</PageHeader>
      <DataTable ref={table} source="admin-pricing" name="Prices" url="/admin/pricing" empty={{ title: 'No prices set', text: 'Partners cannot confirm uploads until there is a price. Use 0 to make something free.' }}
        quickFilters={[{ name: 'partner', label: 'Special prices for', link: true, options: (partners.data ?? []).map((p) => ({ value: p._id, label: p.organizationName })) }, { name: 'kind', label: 'Kind', link: true, options: options(PRICE_KIND) }]}
        columns={[
          { key: 'name', label: 'Name', locked: true, pinned: true, fill: true, cell: (r) => <Two a={r.name} b={PRICE_KIND[r.kind]} /> }, { key: 'kind', label: 'Kind', options: options(PRICE_KIND), hidden: true }, { key: 'value', label: 'Price', type: 'number', cell: (r) => <span className="font-semibold">{show(r)}</span> }, { key: 'valueType', label: 'Calculated as', hidden: true },
          { key: 'partner', label: 'Partner', cell: (r) => r.partner?.organizationName ?? 'All' }, { key: 'course', label: 'Course', cell: (r) => r.course?.title ?? 'All' }, { key: 'certificateType', label: 'Certificate', options: options(CERT_TYPE), cell: (r) => CERT_TYPE[r.certificateType] ?? 'All' }, { key: 'minQuantity', label: 'From quantity', type: 'number' },
          { key: 'effectiveFrom', label: 'Starts', type: 'date' }, { key: 'effectiveTo', label: 'Ends', type: 'date' }, { key: 'state', label: 'State', status: STATUS.price, value: stateOf },
        ]}
        rowActions={[
          { key: 'edit', label: 'Edit price', icon: Pencil, show: () => manage, onSelect: (rule) => setDialog({ type: 'form', rule }) }, { key: 'history', label: 'Price history', icon: HistoryIcon, onSelect: (rule) => setDialog({ type: 'history', rule }) }, { key: 'delete', label: 'Delete price', icon: Trash2, danger: true, show: () => manage, onSelect: (rule) => setDialog({ type: 'delete', rule }) },
        ]}
        bulkActions={manage ? [
          { key: 'on', label: 'Turn on', icon: CirclePlay, text: 'New orders use these prices within their dates. Existing orders keep their price.', skip: (r) => r.isActive && 'already on', run: turn(true) }, { key: 'off', label: 'Turn off', icon: CirclePause, text: 'New orders stop using these prices. Existing orders keep their price.', skip: (r) => !r.isActive && 'already off', run: turn(false) },
        ] : []} />
      {dialog?.type === 'form' && <RuleForm rule={dialog.rule} partnerId={params.get('partner')} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.type === 'history' && <History rule={dialog.rule} onClose={() => setDialog(null)} />}
      {dialog?.type === 'delete' && <Confirm danger title={`Delete ${dialog.rule.name}?`} text="New orders stop using it at once. Existing orders keep their price." action="Delete price" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { const r = await run(() => api.delete(`/admin/pricing/${dialog.rule._id}`)); if (r.ok) reload(); return r.ok; }} />}</>
  );
}
