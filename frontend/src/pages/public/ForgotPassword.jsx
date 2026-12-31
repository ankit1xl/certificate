import { useState } from 'react';
import { z } from 'zod';
import AuthPage, { Sent } from '@/components/AuthPage';
import { Button, Field, FormError, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { useZodForm } from '@/lib/hooks';
import { email } from '@/lib/schemas';

const schema = z.object({ email });
export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { email: '' });
  return (
    <AuthPage title="Reset your password" footer={<TextLink to="/login">Back to sign in</TextLink>}>
      {sent ? <Sent title="Check your email" text="If that address has an account, a reset link is on its way. It works for 30 minutes." /> : (
        <form noValidate className="space-y-4" onSubmit={submit(async (v) => { await api.post('/auth/forgot-password', v); setSent(true); })}>
          <Field label="Email" type="email" autoComplete="email" error={errors.email} {...register('email')} />
          <FormError error={errors.root} />
          <Button type="submit" busy={isSubmitting} className="w-full">Email me a reset link</Button>
        </form>
      )}
    </AuthPage>
  );
}
