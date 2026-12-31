import { useState } from 'react';
import { z } from 'zod';
import AuthPage, { Sent } from '@/components/AuthPage';
import { Button, Field, FormError, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { useZodForm } from '@/lib/hooks';
import { email, gst, password, phone, text } from '@/lib/schemas';

const schema = z.object({ organizationName: text('Organization name', 160), organizationType: text('Organization type', 80), contactPerson: text('Contact person', 120), phone, email, address: text('Address', 400), gstNumber: gst, password });
const TYPES = ['College or university', 'School', 'Training centre', 'Company', 'Non-profit', 'Government body', 'Other'].map((t) => ({ value: t, label: t }));
export default function PartnerRegister() {
  const [sent, setSent] = useState(false);
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { organizationName: '', organizationType: '', contactPerson: '', phone: '', email: '', address: '', gstNumber: '', password: '' });
  return (
    <AuthPage wide title="Register as a partner" text="Upload students in bulk and manage their certificates. We review each application before the account opens." footer={<>Have a question first? <TextLink to="/contact?type=partner">Send an enquiry</TextLink></>}>
      {sent ? <Sent title="Application received" text="We will email you once it has been reviewed. You can sign in after approval." /> : (
        <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={submit(async (v) => { await api.post('/partners/register', v); setSent(true); })}>
          <Field label="Organization name" autoComplete="organization" error={errors.organizationName} {...register('organizationName')} />
          <Field label="Organization type" as="select" placeholder="Choose one" options={TYPES} error={errors.organizationType} {...register('organizationType')} />
          <Field label="Contact person" autoComplete="name" error={errors.contactPerson} {...register('contactPerson')} />
          <Field label="Phone" type="tel" autoComplete="tel" error={errors.phone} {...register('phone')} />
          <Field label="Address" as="textarea" rows={2} className="sm:col-span-2" autoComplete="street-address" error={errors.address} {...register('address')} />
          <Field label="GST number" optional className="sm:col-span-2" error={errors.gstNumber} {...register('gstNumber')} />
          <Field label="Email" type="email" autoComplete="username" hint="You will sign in with this" error={errors.email} {...register('email')} />
          <Field label="Password" type="password" autoComplete="new-password" hint="At least 10 characters with a letter and a number" error={errors.password} {...register('password')} />
          <div className="space-y-4 sm:col-span-2"><FormError error={errors.root} /><Button type="submit" busy={isSubmitting}>Send application</Button></div>
        </form>
      )}
    </AuthPage>
  );
}
