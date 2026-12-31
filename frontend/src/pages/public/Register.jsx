import { useState } from 'react';
import { z } from 'zod';
import AuthPage, { Sent } from '@/components/AuthPage';
import { Button, Field, FormError, TextLink } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { api } from '@/lib/api';
import { useZodForm } from '@/lib/hooks';
import { email, optPhone, text } from '@/lib/schemas';

const schema = z.object({ name: text('Name', 120), email, phone: optPhone });
export default function Register() {
  const { site } = useSite();
  const [sent, setSent] = useState(false);
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { name: '', email: '', phone: '' });
  const footer = <>Already have an account? <TextLink to="/login">Sign in</TextLink></>;
  if (!site.allowStudentRegistration) return <AuthPage title="Student registration" footer={footer}><Sent title="Registration is closed" text="Accounts are currently created by our team or by your institution. Contact us if you want to enroll." /></AuthPage>;
  return (
    <AuthPage title="Create a student account" text="We will email you a link to set your password." footer={footer}>
      {sent ? <Sent title="Check your email" text="Open the link we sent to set your password, then sign in." /> : (
        <form noValidate className="space-y-4" onSubmit={submit(async (v) => { await api.post('/auth/register', v); setSent(true); })}>
          <Field label="Full name" autoComplete="name" hint="Exactly as it should appear on your certificates" error={errors.name} {...register('name')} />
          <Field label="Email" type="email" autoComplete="email" error={errors.email} {...register('email')} />
          <Field label="Phone" type="tel" autoComplete="tel" optional error={errors.phone} {...register('phone')} />
          <FormError error={errors.root} />
          <Button type="submit" busy={isSubmitting} className="w-full">Create account</Button>
        </form>
      )}
    </AuthPage>
  );
}
