// featureos:table-standard-format1@1.8.2
import { KeyRound, LogOut } from 'lucide-react';
import { useRef } from 'react';
import { z } from 'zod';
import DataTable from '@/components/table/DataTable';
import { Badge, Button, Card, Field, FormError } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { device } from '@/lib/format';
import { useAction, useZodForm } from '@/lib/hooks';
import { password } from '@/lib/schemas';

const schema = z.object({ currentPassword: z.string().min(1, 'Current password is required'), password, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The passwords do not match' });
const empty = { currentPassword: '', password: '', confirm: '' };
const REASON = { bad_credentials: 'Wrong password', locked: 'Locked', inactive: 'Account inactive' };

export default function SecurityCard() {
  const devices = useRef(null);
  const toast = useToast();
  const { run } = useAction();
  const { register, submit, reset, formState: { errors, isSubmitting } } = useZodForm(schema, empty);
  return (
    <div className="space-y-6">
      <Card icon={KeyRound} title="Change password">
        <form noValidate className="max-w-md space-y-4" onSubmit={submit(async (v) => { const r = await api.post('/auth/change-password', { currentPassword: v.currentPassword, password: v.password }); toast.success(r.message); reset(empty); devices.current?.reload(); })}>
          <Field label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword} {...register('currentPassword')} />
          <Field label="New password" type="password" autoComplete="new-password" hint="At least 10 characters with a letter and a number" error={errors.password} {...register('password')} />
          <Field label="Repeat new password" type="password" autoComplete="new-password" error={errors.confirm} {...register('confirm')} />
          <FormError error={errors.root} />
          <Button type="submit" busy={isSubmitting}>Change password</Button>
        </form>
      </Card>
      <DataTable ref={devices} title="Signed-in devices" name="Signed-in devices" paramPrefix="dev" defaultLimit={10} url="/auth/sessions" source="my-devices" rowName={(s) => device(s.userAgent)} columns={[
        { key: 'userAgent', label: 'Device', locked: true, fill: true, value: (s) => device(s.userAgent), cell: (s) => <span className="inline-flex flex-wrap gap-2">{device(s.userAgent)}{s.current && <Badge tone="info">This device</Badge>}</span> }, { key: 'updatedAt', label: 'Last active', type: 'datetime' }, { key: 'createdAt', label: 'Signed in', type: 'datetime', hidden: true }, { key: 'ip', label: 'IP address', hidden: true },
      ]} rowActions={[{ key: 'out', label: 'Sign out', icon: LogOut, show: (s) => !s.current, onSelect: async (s) => { if ((await run(() => api.delete(`/auth/sessions/${s._id}`), { name: s._id })).ok) devices.current?.reload(); } }]} />
      <DataTable title="Recent sign-ins" name="Recent sign-ins" paramPrefix="log" source="my-logins" url="/auth/logins" defaultLimit={10} rowName={(h) => `sign-in from ${device(h.userAgent)}`} columns={[
        { key: 'createdAt', label: 'When', type: 'datetime', locked: true }, { key: 'userAgent', label: 'Device', fill: true, value: (h) => device(h.userAgent) }, { key: 'success', label: 'Result', type: 'boolean', options: [{ value: 'true', label: 'Signed in' }, { value: 'false', label: 'Refused' }], cell: (h) => <Badge tone={h.success ? 'good' : 'bad'}>{h.success ? 'Signed in' : REASON[h.reason] ?? 'Refused'}</Badge> }, { key: 'ip', label: 'IP address', hidden: true },
      ]} />
    </div>
  );
}
