import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import AuthPage from '@/components/AuthPage';
import { Button, Field, FormError, TextLink } from '@/components/ui';
import { homeFor, useAuth } from '@/context/AuthContext';
import { useSite } from '@/context/SiteContext';
import { useZodForm } from '@/lib/hooks';
import { email } from '@/lib/schemas';

/** The API documentation comes from the server and is not a page of this app, so the browser has to load it. */
const DOCS = '/api/docs';
function OpenDocs() { useEffect(() => { window.location.replace(DOCS); }, []); return <p role="status" className="p-10 text-center">Opening the documentation…</p>; }

const schema = z.object({ email, password: z.string().min(1, 'Password is required') });
export default function Login() {
  const { user, login } = useAuth();
  const { site } = useSite();
  const { state, search } = useLocation();
  const { register, submit, formState: { errors, isSubmitting } } = useZodForm(schema, { email: '', password: '' });
  if (user) {
    const home = homeFor(user);
    if (user.role === 'super_admin' && new URLSearchParams(search).get('next') === DOCS) return <OpenDocs />;
    // Only return to a page that belongs to this account's area.
    return <Navigate to={state?.from?.startsWith(`/${home.split('/')[1]}/`) ? state.from : home} replace />;
  }
  return (
    <AuthPage title="Sign in" text="For students, partners and staff." footer={<>New here? {site.allowStudentRegistration && <><TextLink to="/register">Create a student account</TextLink> or </>}<TextLink to="/partners/register">{site.allowStudentRegistration ? 'register as a partner' : 'Register as a partner'}</TextLink></>}>
      <form noValidate className="space-y-4" onSubmit={submit(login)}>
        <Field label="Email" type="email" autoComplete="username" error={errors.email} {...register('email')} />
        <Field label="Password" type="password" autoComplete="current-password" error={errors.password} {...register('password')} />
        <FormError error={errors.root} />
        <Button type="submit" busy={isSubmitting} className="w-full">Sign in</Button>
        <p className="text-center"><TextLink to="/forgot-password">Forgot password?</TextLink></p>
      </form>
    </AuthPage>
  );
}
