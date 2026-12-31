import { z } from 'zod';
import SecurityCard from '@/components/SecurityCard';
import { Button, Card, Details, Field, FormError, Loaded, PageHeader } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useApi, useTitle, useZodForm } from '@/lib/hooks';
import { optional, optPhone } from '@/lib/schemas';

const schema = z.object({ phone: optPhone, address: optional(400) });
function Form({ profile }) {
  const toast = useToast();
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { phone: profile.phone ?? '', address: profile.address ?? '' });
  return (
    <Card title="Contact details"><Details items={[['Name', profile.name], ['Email', profile.email]]} /><p className="mt-2 mb-5 text-sm text-muted">Your name is printed on certificates. Contact support to correct it.</p>
      <form noValidate className="max-w-md space-y-4" onSubmit={submit(async (v) => toast.success((await api.put('/students/profile', v)).message))}><Field label="Phone" type="tel" optional error={errors.phone} {...register('phone')} /><Field label="Address" as="textarea" optional error={errors.address} {...register('address')} /><FormError error={errors.root} /><Button type="submit" busy={isSubmitting}>Save changes</Button></form></Card>
  );
}
export default function Profile() {
  const query = useApi('/students/profile');
  useTitle('Profile');
  return <><PageHeader title="Profile" /><div className="space-y-6"><Loaded query={query} rows={2}>{(p) => <Form profile={p} />}</Loaded><SecurityCard /></div></>;
}
