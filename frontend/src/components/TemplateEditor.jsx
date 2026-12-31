import { Eye, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button, Card, Field, FormError } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useAction, useZodForm } from '@/lib/hooks';
import { CERT_TYPE } from '@/lib/labels';
import { optional, text } from '@/lib/schemas';

const schema = z.object({ layout: z.string(), title: text('Title', 80), preamble: text('Opening line', 160), body: text('Body', 400), primaryColor: z.string(), accentColor: z.string(), signatoryName: optional(120), signatoryTitle: optional(120) });
const LAYOUTS = [{ value: 'classic', label: 'Classic frame' }, { value: 'modern', label: 'Modern corners' }, { value: 'ornate', label: 'Ornate guilloche' }];

export default function TemplateEditor({ template: t, canManage, onSaved }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const [url, setUrl] = useState(null);
  const { register, submit, getValues, formState: { errors, isSubmitting } } = useZodForm(schema, Object.fromEntries(Object.keys(schema.shape).map((k) => [k, t[k] ?? ''])));
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const preview = () => run(async () => { setUrl(URL.createObjectURL(await api.blob(`/admin/certificate-templates/${t.type}/preview`, { method: 'post', data: getValues() }))); return {}; }, { name: 'preview' });
  useEffect(() => {
    let live = true;
    const { layout, title, preamble, body, primaryColor, accentColor, signatoryName, signatoryTitle } = t;
    api.blob(`/admin/certificate-templates/${t.type}/preview`, { method: 'post', data: { layout, title, preamble, body, primaryColor, accentColor, signatoryName, signatoryTitle } }).then((b) => { if (live) setUrl(URL.createObjectURL(b)); }).catch(() => {});
    return () => { live = false; };
  }, [t]);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[24rem_1fr]">
      <Card icon={Palette} title={`${CERT_TYPE[t.type]} certificate`}>
        <form noValidate onSubmit={submit(async (v) => { toast.success((await api.put(`/admin/certificate-templates/${t.type}`, v)).message); onSaved(); })}>
          <fieldset disabled={!canManage} className="space-y-4">
            <Field label="Design" as="select" options={LAYOUTS} {...register('layout')} /><Field label="Title" error={errors.title} {...register('title')} /><Field label="Opening line" error={errors.preamble} {...register('preamble')} />
            <Field label="Body" as="textarea" rows={3} hint="{{courseName}}, {{studentName}} and {{organizationName}} are filled in for you" error={errors.body} {...register('body')} />
            <div className="grid grid-cols-2 gap-4"><Field label="Main colour" type="color" {...register('primaryColor')} /><Field label="Accent colour" type="color" {...register('accentColor')} /></div>
            <Field label="Signed by" optional error={errors.signatoryName} {...register('signatoryName')} /><Field label="Their position" optional error={errors.signatoryTitle} {...register('signatoryTitle')} />
            <Field label={t.hasSignature ? 'Replace signature image' : 'Signature image'} type="file" accept="image/png,image/jpeg" className="[&_input]:py-2" hint="PNG with a clear background works best. Up to 2 MB." onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && (await run(() => api.upload(`/admin/certificate-templates/${t.type}/signature`, f), { name: 'sign' })).ok) preview(); }} />
            <FormError error={errors.root} />
          </fieldset>
          <div className="mt-5 flex flex-wrap gap-2">{canManage && <Button type="submit" busy={isSubmitting}>Save template</Button>}<Button variant="secondary" busy={busy === 'preview'} onClick={preview}>Update preview</Button></div>
        </form>
      </Card>
      <Card icon={Eye} title="Preview">{url ? <iframe title="Certificate preview" src={`${url}#toolbar=0&view=FitH`} className="aspect-[1.35] w-full rounded border border-line" /> : <p className="py-24 text-center text-muted">Preparing preview…</p>}<p className="mt-3 text-sm text-muted">Certificates that are already issued do not change.</p></Card>
    </div>
  );
}
