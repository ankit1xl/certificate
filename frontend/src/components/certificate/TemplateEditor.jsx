import { Download, Eye, RotateCcw, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Badge, Button, Card, Confirm, Field, FormError, Tabs } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api, saveBlob } from '@/lib/api';
import { useAction, useZodForm } from '@/lib/hooks';
import { CERT_TYPE } from '@/lib/labels';
import { optional, text } from '@/lib/schemas';
import { shrinkPhoto } from '@/lib/shrinkPhoto';
import './certificate.css';
import { merge } from './design';
import DesignCanvas from './DesignCanvas';
import ElementPanel from './ElementPanel';
import LayoutPicker from './LayoutPicker';

const schema = z.object({ layout: z.string(), title: text('Title', 80), preamble: text('Opening line', 160), body: text('Course text', 400), extra: optional(300), primaryColor: z.string(), accentColor: z.string(), paperColor: z.string(), signatoryName: optional(120), signatoryTitle: optional(120) });
const FIELDS = Object.keys(schema.shape);
const QR_MIN = 64;
const TABS = [{ value: 'design', label: 'Design' }, { value: 'words', label: 'Words' }, { value: 'parts', label: 'Position and style' }];

/** Edits one certificate type. What is on the right is the real PDF, made by the server from what is on the left. */
export default function TemplateEditor({ template: t, canManage, onSaved, onDirty }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const { register, submit, setValue, control, formState: { errors, isDirty, isSubmitting } } = useZodForm(schema, Object.fromEntries(FIELDS.map((k) => [k, t[k] ?? (k === 'paperColor' ? '#ffffff' : '')])));
  const form = useWatch({ control });
  const [changes, setChanges] = useState(t.elements);
  const [tab, setTab] = useState('design');
  const [selected, setSelected] = useState('title');
  const [hasBackground, setHasBackground] = useState(t.hasBackground);
  const [pictures, setPictures] = useState(0); // a new signature or background: same form, new preview
  const [file, setFile] = useState(null);
  const [problem, setProblem] = useState(null);
  const [asking, setAsking] = useState(false);
  const turn = useRef(0);
  const dirty = isDirty || changes !== t.elements;
  const elements = useMemo(() => merge(t.standard, changes, form), [t.standard, changes, form]);
  const usable = Object.keys(elements).filter((k) => (k !== 'logo' || t.hasLogo) && (k !== 'extra' || form.extra));
  const chosen = usable.includes(selected) ? selected : 'title';
  const values = useMemo(() => ({ ...form, elements: changes }), [form, changes]);

  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  useEffect(() => { // shortly after the last change; an older answer never replaces a newer one
    const mine = (turn.current += 1);
    const timer = setTimeout(async () => {
      try {
        const blob = await api.blob(`/admin/certificate-templates/${t.type}/preview`, { method: 'post', data: values });
        if (mine === turn.current) { setFile(blob); setProblem(null); }
      } catch (error) { if (mine === turn.current) setProblem(error.message); }
    }, 350);
    return () => clearTimeout(timer);
  }, [values, pictures, t.type]);

  const change = (key, props) => setChanges((all) => ({ ...all, [key]: { ...all[key], ...props } }));
  const reset = (key) => setChanges((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
  const upload = (path, after) => async (e) => {
    const picked = e.target.files[0]; e.target.value = '';
    if (!picked) return;
    const { ok } = await run(async () => api.upload(`/admin/certificate-templates/${t.type}/${path}`, path === 'background' ? await shrinkPhoto(picked) : picked), { name: path });
    if (ok) { after?.(); setPictures((n) => n + 1); }
  };
  const pick = (layout) => setValue('layout', layout, { shouldDirty: true });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[25rem_minmax(0,1fr)]">
      <Card title={`${CERT_TYPE[t.type]} certificate`} action={dirty && <Badge tone="warn">Not saved yet</Badge>}>
        <Tabs label="What to change" value={tab} onChange={setTab} tabs={TABS} />
        <form noValidate onSubmit={submit(async (v) => { toast.success((await api.put(`/admin/certificate-templates/${t.type}`, { ...v, elements: changes })).message); onSaved(); })}>
          <fieldset disabled={!canManage}>
            <div hidden={tab !== 'design'} className="space-y-4">
              <LayoutPicker value={form.layout} onChange={pick} primary={form.primaryColor} accent={form.accentColor} paper={form.paperColor} />
              {errors.layout && <p role="alert" className="text-sm text-bad">{errors.layout.message}</p>}
              <Field label={hasBackground ? 'Replace your own background' : 'Your own background'} type="file" accept="image/png,image/jpeg" className="[&_input]:py-2" disabled={busy === 'background'} hint="PNG or JPEG for A4 on its side (297 by 210 mm), best 2200 by 1556 pixels. Leave the middle light, so the text can be read." onChange={upload('background', () => { setHasBackground(true); pick('own'); })} />
              <div className="grid grid-cols-3 gap-3"><Field label="Main colour" type="color" {...register('primaryColor')} /><Field label="Accent" type="color" {...register('accentColor')} /><Field label="Paper" type="color" {...register('paperColor')} /></div>
            </div>
            <div hidden={tab !== 'words'} className="space-y-4">
              <Field label="Title" error={errors.title} {...register('title')} /><Field label="Opening line" error={errors.preamble} {...register('preamble')} />
              <Field label="Course text" as="textarea" rows={3} hint="{{courseName}}, {{studentName}} and {{organizationName}} are filled in for you" error={errors.body} {...register('body')} />
              <Field label="Extra line" optional hint="For example an accreditation or licence number. {{certificateId}} works here too." error={errors.extra} {...register('extra')} />
              <Field label="Signed by" optional error={errors.signatoryName} {...register('signatoryName')} /><Field label="Their position" optional error={errors.signatoryTitle} {...register('signatoryTitle')} />
              <Field label={t.hasSignature ? 'Replace signature image' : 'Signature image'} type="file" accept="image/png,image/jpeg" className="[&_input]:py-2" disabled={busy === 'signature'} hint="PNG with a clear background works best. Up to 2 MB." onChange={upload('signature')} />
            </div>
            <div hidden={tab !== 'parts'}>
              <ElementPanel key={chosen} keys={usable} selected={chosen} onSelect={setSelected} elements={elements} changed={Boolean(changes[chosen])} required={t.required} qrMin={QR_MIN} onChange={change} onReset={() => reset(chosen)} />
            </div>
          </fieldset>
          <div className="mt-5 space-y-3">
            <FormError error={errors.root ?? (tab !== 'words' && ['title', 'preamble', 'body', 'extra', 'signatoryName', 'signatoryTitle'].some((k) => errors[k]) ? { message: 'Check the texts under Words.' } : null)} />
            {canManage && <div className="flex flex-wrap gap-2"><Button type="submit" icon={Save} busy={isSubmitting}>Save template</Button>{Object.keys(changes).length > 0 && <Button variant="ghost" icon={RotateCcw} onClick={() => setAsking(true)}>Standard arrangement</Button>}</div>}
          </div>
        </form>
      </Card>
      <Card icon={Eye} title="Preview" className="xl:sticky xl:top-[calc(var(--header-h)+1rem)]" action={file && <Button size="sm" variant="secondary" icon={Download} onClick={() => saveBlob(file, `${t.type}-sample.pdf`)}>Sample PDF</Button>}>
        <DesignCanvas file={file} elements={elements} shown={usable.filter((k) => !elements[k].hidden)} selected={tab === 'parts' ? chosen : null} onSelect={(key) => { setSelected(key); setTab('parts'); }} onChange={change} qrMin={QR_MIN} locked={!canManage} />
        {problem && <p role="alert" className="mt-3 text-sm text-bad">{problem}</p>}
        <p className="mt-3 text-sm text-muted">{canManage && 'Drag any part to move it, or choose it and use the arrow keys. '}Certificates that are already issued keep the look they have.</p>
      </Card>
      {asking && <Confirm title="Go back to the standard arrangement?" text="Every part returns to its standard place and style. Your texts, colours and background stay. Nothing is final until you save." action="Use the standard arrangement" onConfirm={() => { setChanges({}); setAsking(false); }} onClose={() => setAsking(false)} />}
    </div>
  );
}
