import { useState } from 'react';
import { z } from 'zod';
import AuthPage, { Sent } from '@/components/AuthPage';
import { Button, Field, FormError, Loaded, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi, useZodForm } from '@/lib/hooks';
import { email, gst, password, phone, text } from '@/lib/schemas';
import { shrinkPhoto } from '@/lib/shrinkPhoto';

const paper = z.any().transform((list) => list?.[0]);
const KEYS = ['registration', 'tax', 'other'];
const papersOf = (rules, country) => rules.byCountry[country] ?? rules.general;
const schemaFor = (rules) => z.object({ organizationName: text('Organization name', 160), organizationType: text('Organization type', 80), contactPerson: text('Contact person', 120), phone, email, address: text('Address', 400), country: text('Country'), gstNumber: gst, password, registration: paper, tax: paper, other: paper }).superRefine((v, ctx) => {
  if (v.country) for (const d of papersOf(rules, v.country)) if (d.required && !v[d.key]) ctx.addIssue({ code: 'custom', path: [d.key], message: `Add this document. ${d.hint}` });
});
const STEPS = [['We review your application and documents', 'You receive an email with the result.'], ['You sign in and upload your students', 'An Excel or CSV file is checked first, so you can correct problems.'], ['You confirm and pay for the batch', 'Nothing is charged before you confirm.'], ['You follow and download certificates', 'You see only the students of your own organization.']];
const TYPES = ['College or university', 'School', 'Training centre', 'Company', 'Non-profit', 'Government body', 'Other'].map((t) => ({ value: t, label: t }));
async function send(values, maxMb) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) if (!KEYS.includes(key) && value) form.append(key, value);
  const files = (await Promise.all(KEYS.map(async (key) => [key, values[key] && await shrinkPhoto(values[key])]))).filter(([, file]) => file);
  if (files.reduce((sum, [, file]) => sum + file.size, 0) > maxMb * 1024 * 1024) throw new Error(`The documents are too large. Together they can have at most ${maxMb} MB. Save the PDF in a smaller size or send a photo.`);
  for (const [key, file] of files) form.append(key, file);
  await api.post('/partners/register', form);
}
function Application({ rules, onSent }) {
  const { register, submit, watch, resetField, formState: { errors, isSubmitting } } = useZodForm(schemaFor(rules), { organizationName: '', organizationType: '', contactPerson: '', phone: '', email: '', address: '', country: '', gstNumber: '', password: '', registration: '', tax: '', other: '' });
  const country = watch('country');
  return (
        <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={submit(async (v) => { await send(v.country === 'IN' ? v : { ...v, gstNumber: '' }, rules.maxMb); onSent(); })}>
          <Field label="Organization name" autoComplete="organization" error={errors.organizationName} {...register('organizationName')} />
          <Field label="Organization type" as="select" placeholder="Choose one" options={TYPES} error={errors.organizationType} {...register('organizationType')} />
          <Field label="Contact person" autoComplete="name" error={errors.contactPerson} {...register('contactPerson')} />
          <Field label="Phone" type="tel" autoComplete="tel" error={errors.phone} {...register('phone')} />
          <Field label="Address" as="textarea" rows={2} className="sm:col-span-2" autoComplete="street-address" error={errors.address} {...register('address')} />
          <Field label="Country" as="select" placeholder="Choose one" className={country === 'IN' ? undefined : 'sm:col-span-2'} autoComplete="country" options={rules.countries.map((c) => ({ value: c.code, label: c.name }))} error={errors.country} hint={country ? undefined : 'We then show which documents we need'} {...register('country', { onChange: () => { for (const key of KEYS) resetField(key); resetField('gstNumber'); } })} />
          {country === 'IN' && <Field label="GST number" optional error={errors.gstNumber} {...register('gstNumber')} />}
          {country && <fieldset className="grid gap-4 rounded-lg border border-line p-4 sm:col-span-2">
            <legend className="px-1 font-semibold">Verification documents</legend>
            <p className="text-sm text-muted">PDF, PNG or JPEG, at most {rules.maxMb} MB together. Only the staff who review applications can open them.</p>
            {papersOf(rules, country).map((d) => <Field key={`${country}-${d.key}`} label={d.label} optional={!d.required} type="file" accept="application/pdf,image/png,image/jpeg" className="[&_input]:py-2" hint={d.hint} error={errors[d.key]} {...register(d.key)} />)}
          </fieldset>}
          <Field label="Email" type="email" autoComplete="username" hint="You will sign in with this" error={errors.email} {...register('email')} />
          <Field label="Password" type="password" autoComplete="new-password" hint="At least 10 characters with a letter and a number" error={errors.password} {...register('password')} />
          <div className="space-y-4 sm:col-span-2"><FormError error={errors.root} /><Button type="submit" busy={isSubmitting}>Send application</Button></div>
        </form>
  );
}
export default function PartnerRegister() {
  const [sent, setSent] = useState(false);
  const query = useApi('/partners/document-rules');
  return (
    <AuthPage wide eyebrow="For partners" aside={<aside aria-label="After you apply" className="site-aside"><h2>What happens next</h2><ol className="site-steps">{STEPS.map(([name, text]) => <li key={name}><p className="font-semibold">{name}</p><p className="text-muted">{text}</p></li>)}</ol></aside>} title="Register as a partner" text="Upload students in bulk and manage their certificates. We review each application before the account opens." footer={<>Have a question first? <TextLink to="/contact?type=partner">Send an enquiry</TextLink></>}>
      {sent ? <Sent title="Application received" text="We will email you once it has been reviewed. You can sign in after approval." /> : <Loaded query={query}>{(rules) => <Application rules={rules} onSent={() => setSent(true)} />}</Loaded>}
    </AuthPage>
  );
}
