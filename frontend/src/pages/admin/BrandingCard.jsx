import { AppWindow, Image, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Field, FormError, IconButton } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';

const STEP = 5;
const SITE = { min: 50, max: 150 };
const CERTIFICATE = { min: 50, max: 140 }; // the same limits as the server
const POINT = 0.45; // the certificate preview is drawn at this share of a printed point

function SizeControl({ label, value, onChange, min, max, disabled }) {
  const set = (v) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <div className="flex items-end gap-1">
      <IconButton label={`Smaller: ${label.toLowerCase()}`} icon={Minus} disabled={disabled || value <= min} onClick={() => set(value - STEP)} className="disabled:opacity-40" />
      <label className="min-w-0 flex-1 text-sm font-semibold"><span className="ui-label flex justify-between gap-3"><span>{label}</span><span className="tabular-nums">{value}%</span></span>
        <input type="range" min={min} max={max} step={STEP} value={value} disabled={disabled} aria-valuetext={`${value}%`} onChange={(e) => set(Number(e.target.value))} className="h-11 w-full accent-(--primary)" /></label>
      <IconButton label={`Larger: ${label.toLowerCase()}`} icon={Plus} disabled={disabled || value >= max} onClick={() => set(value + STEP)} className="disabled:opacity-40" />
    </div>
  );
}

function LogoSizes({ data, manage, onSaved }) {
  const { run, busy } = useAction();
  const [site, setSite] = useState(data.logoScale);
  const [certificate, setCertificate] = useState(data.certificateLogoScale);
  const [error, setError] = useState(null);
  const src = `/api/logo?v=${data.logoVersion}`;
  const changed = site !== data.logoScale || certificate !== data.certificateLogoScale;
  const save = async () => {
    const r = await run(() => api.put('/admin/settings', { logoScale: site, certificateLogoScale: certificate }));
    if (r.ok) onSaved(); else setError(r.error);
  };
  return (
    <div className="space-y-5 border-t border-line pt-5">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <SizeControl label="Size on the website" value={site} onChange={setSite} disabled={!manage} {...SITE} />
          <div aria-hidden className="flex h-18 items-center gap-2.5 overflow-hidden rounded-lg border border-line bg-surface px-4">
            <img src={src} alt="" className="shrink-0 object-contain" style={{ height: `${2.25 * site / 100}rem`, maxWidth: `${7 * site / 100}rem` }} /><span className="truncate font-serif text-lg font-semibold">{data.organizationName}</span>
          </div>
        </div>
        <div className="min-w-0 space-y-3">
          <SizeControl label="Size on certificates" value={certificate} onChange={setCertificate} disabled={!manage} {...CERTIFICATE} />
          <div aria-hidden className="overflow-hidden rounded-lg border border-line bg-white px-4 pt-3 pb-4 text-center text-[#22303c]">
            <div className="mx-auto flex items-end justify-center" style={{ height: 73 * POINT * 2 }}><img src={src} alt="" className="object-contain" style={{ maxHeight: 52 * POINT * 2 * certificate / 100, maxWidth: 180 * POINT * 2 * certificate / 100 }} /></div>
            <p className="mt-1 truncate text-xs font-bold text-[#5c6b78]">{data.organizationName}</p><p className="font-serif text-2xl font-bold">Certificate</p>
          </div>
        </div>
      </div>
      <p className="text-sm text-muted">The certificate size applies to certificates issued from now on. Those already issued stay as they are.</p>
      <FormError error={error} />
      {manage && <div className="flex flex-wrap gap-2"><Button busy={busy} disabled={!changed} onClick={save}>Save sizes</Button>{(site !== 100 || certificate !== 100) && <Button variant="secondary" onClick={() => { setSite(100); setCertificate(100); }}>Back to normal size</Button>}</div>}
    </div>
  );
}

/** The logo, its sizes and the small icon in the browser tab. */
export default function BrandingCard({ data, manage, onSaved }) {
  const { run, busy } = useAction();
  const upload = (url) => async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file && (await run(() => api.upload(url, file))).ok) onSaved();
  };
  return (
    <>
      <Card icon={Image} title="Logo"><div className="space-y-5">
        <div className="flex flex-wrap items-center gap-6">{data.hasLogo ? <img src={`/api/logo?v=${data.logoVersion}`} alt="Current logo" className="h-16 max-w-48 rounded bg-white object-contain p-2" /> : <p className="text-muted">No logo yet.</p>}
          {manage && <Field label={data.hasLogo ? 'Replace logo' : 'Upload logo'} type="file" accept="image/png,image/jpeg" disabled={busy} className="[&_input]:py-2" hint="PNG or JPEG, up to 2 MB. Printed at the top of certificates." onChange={upload('/admin/settings/logo')} />}</div>
        {data.hasLogo && <LogoSizes data={data} manage={manage} onSaved={onSaved} />}
      </div></Card>
      <Card icon={AppWindow} title="Browser icon (favicon)"><div className="flex flex-wrap items-center gap-6">
        <span className="grid size-16 place-items-center rounded border border-line bg-white"><img src={data.faviconVersion ? `/api/favicon?v=${data.faviconVersion}` : '/favicon.svg'} alt={data.faviconVersion ? 'Current browser icon' : 'Standard browser icon'} className="size-8 object-contain" /></span>
        {manage && <Field label={data.faviconVersion ? 'Replace icon' : 'Upload icon'} type="file" accept=".png,.jpg,.jpeg,.ico" disabled={busy} className="[&_input]:py-2" hint="The small picture in the browser tab. A square PNG, JPEG or ICO, up to 1 MB." onChange={upload('/admin/settings/favicon')} />}
      </div></Card>
    </>
  );
}
