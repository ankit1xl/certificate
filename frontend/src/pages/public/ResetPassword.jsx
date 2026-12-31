import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import AuthPage, { Sent } from '@/components/AuthPage';
import { Button, Field, FormError, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { useZodForm } from '@/lib/hooks';
import { password } from '@/lib/schemas';

const schema = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The passwords do not match' });
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [done, setDone] = useState(false);
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { password: '', confirm: '' });
  if (done) return <AuthPage title="Password saved"><Sent title="You can sign in now" text="Use your email and new password." /><Button to="/login" className="mt-4">Sign in</Button></AuthPage>;
  if (!token) return <AuthPage title="Set your password"><Sent title="This link is incomplete" text="Open the full link from your email, or request a new one." /><Button to="/forgot-password" className="mt-4">Request a new link</Button></AuthPage>;
  return (
    <AuthPage title="Set your password" footer={<>Link expired? <TextLink to="/forgot-password">Request a new one</TextLink></>}>
      <form noValidate className="space-y-4" onSubmit={submit(async (v) => { await api.post('/auth/reset-password', { token, password: v.password }); setDone(true); })}>
        <Field label="New password" type="password" autoComplete="new-password" hint="At least 10 characters with a letter and a number" error={errors.password} {...register('password')} />
        <Field label="Repeat new password" type="password" autoComplete="new-password" error={errors.confirm} {...register('confirm')} />
        <FormError error={errors.root} />
        <Button type="submit" busy={isSubmitting} className="w-full">Save password</Button>
      </form>
    </AuthPage>
  );
}
