import { useState } from 'react';
import { z } from 'zod';
import { Button, Field, FormError } from '@/components/ui';
import { api } from '@/lib/api';
import { useZodForm } from '@/lib/hooks';
import { ENQUIRY, options } from '@/lib/labels';
import { email, optional, optPhone, text } from '@/lib/schemas';

const schema = z.object({ name: text('Name', 120), email, phone: optPhone, organization: optional(160), enquiryType: z.string(), message: optional(3000), website: z.string() });

/** The one enquiry form used across the site. Everything it sends lands in the CRM. */
export default function LeadForm({ source, enquiryType, courseId, action = 'Send enquiry' }) {
  const [sent, setSent] = useState(false);
  const { register, submit, formState: { errors, isSubmitting }, reset } = useZodForm(schema, { name: '', email: '', phone: '', organization: '', enquiryType: enquiryType ?? 'general', message: '', website: '' });
  if (sent) return <div role="status" className="rounded-md bg-good-soft p-5 text-good"><p className="font-semibold">We received your enquiry</p><p className="mt-1">Our team will reply by email.</p><Button variant="ghost" className="mt-3 -ml-4" onClick={() => { reset(); setSent(false); }}>Send another</Button></div>;
  return (
    <form noValidate className="space-y-4" onSubmit={submit(async (v) => { await api.post('/leads', { ...v, source, course: courseId }); setSent(true); })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" autoComplete="name" error={errors.name} {...register('name')} />
        <Field label="Email" type="email" autoComplete="email" error={errors.email} {...register('email')} />
        <Field label="Phone" type="tel" autoComplete="tel" optional error={errors.phone} {...register('phone')} />
        <Field label="Organization" autoComplete="organization" optional error={errors.organization} {...register('organization')} />
      </div>
      {!enquiryType && <Field label="What is this about?" as="select" options={options(ENQUIRY)} {...register('enquiryType')} />}
      <Field label="Message" as="textarea" optional error={errors.message} {...register('message')} />
      <div className="absolute -left-[9999px]" aria-hidden><label>Leave this empty<input tabIndex={-1} autoComplete="off" {...register('website')} /></label></div>
      <FormError error={errors.root} />
      <Button type="submit" busy={isSubmitting}>{action}</Button>
    </form>
  );
}
