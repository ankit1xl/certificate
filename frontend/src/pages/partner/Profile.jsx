import { z } from 'zod';
import SecurityCard from '@/components/SecurityCard';
import { Button, Card, Details, Field, FormError, Loaded, PageHeader } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useApi, useTitle, useZodForm } from '@/lib/hooks';
import { gst, phone, text } from '@/lib/schemas';

const schema = z.object({ contactPerson: text('Contact person', 120), phone, address: text('Address'), organizationType: text('Organization type', 80), gstNumber: gst });
function Form({ profile: p }) {
  const toast = useToast();
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { contactPerson: p.contactPerson, phone: p.phone, address: p.address ?? '', organizationType: p.organizationType ?? '', gstNumber: p.gstNumber ?? '' });
  return (
    <Card title="Organization"><Details items={[['Name', p.organizationName], ['Email', p.email]]} />
      <form noValidate className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-2" onSubmit={submit(async (v) => toast.success((await api.put('/partners/profile', v)).message))}>
        <Field label="Contact person" error={errors.contactPerson} {...register('contactPerson')} /><Field label="Phone" type="tel" error={errors.phone} {...register('phone')} /><Field label="Organization type" error={errors.organizationType} {...register('organizationType')} /><Field label="GST number" optional error={errors.gstNumber} {...register('gstNumber')} />
        <Field label="Address" as="textarea" rows={2} className="sm:col-span-2" error={errors.address} {...register('address')} /><div className="space-y-4 sm:col-span-2"><FormError error={errors.root} /><Button type="submit" busy={isSubmitting}>Save changes</Button></div>
      </form></Card>
  );
}
export default function Profile() {
  const query = useApi('/partners/profile');
  useTitle('Profile');
  return <><PageHeader title="Profile" /><div className="space-y-6"><Loaded query={query} rows={2}>{(p) => <Form profile={p} />}</Loaded><SecurityCard /></div></>;
}
