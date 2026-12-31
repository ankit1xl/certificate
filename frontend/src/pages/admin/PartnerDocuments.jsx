import { Download, FileCheck2, Upload } from 'lucide-react';
import { useRef } from 'react';
import { Badge, Button, Card } from '@/components/ui';
import { api, saveBlob } from '@/lib/api';
import { date } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { shrinkPhoto } from '@/lib/shrinkPhoto';

const size = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
function Row({ rule, file, url, manage, onSaved }) {
  const { run, busy } = useAction();
  const input = useRef(null);
  const send = async (e) => {
    const picked = e.target.files[0];
    e.target.value = '';
    if (picked && (await run(async () => api.upload(url, await shrinkPhoto(picked)))).ok) onSaved();
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{rule.label}</p>
        {file ? <p className="text-sm break-words text-muted">{file.originalName} · {size(file.size)} · {date(file.uploadedAt)}</p> : <p className="mt-1">{rule.required ? <Badge tone="warn">Missing</Badge> : <span className="text-sm text-muted">Not sent (optional)</span>}</p>}
      </div>
      {manage && <div className="flex flex-wrap gap-2">
        {file && <Button variant="secondary" busy={busy} aria-label={`Download ${rule.label}`} onClick={() => run(async () => { const f = await api.file(url); saveBlob(f.blob, f.filename); return {}; })}><Download className="size-4" aria-hidden />Download</Button>}
        <input ref={input} type="file" hidden accept="application/pdf,image/png,image/jpeg" onChange={send} />
        <Button variant="secondary" busy={busy} aria-label={`${file ? 'Replace' : 'Add'} ${rule.label}`} onClick={() => input.current.click()}><Upload className="size-4" aria-hidden />{file ? 'Replace' : 'Add'}</Button>
      </div>}
    </li>
  );
}
/** The papers an organization sent with its application. Only staff who manage partners can open them. */
export default function PartnerDocuments({ partner, rules, manage, onSaved }) {
  return (
    <Card icon={FileCheck2} title="Verification documents">
      <p className="text-muted">Compare the name and number on each document with the details before you approve.</p>
      <ul className="mt-2 divide-y divide-line">{rules.map((r) => <Row key={r.key} rule={r} file={partner.documents?.find((d) => d.key === r.key)} url={`/admin/partners/${partner._id}/documents/${r.key}`} manage={manage} onSaved={onSaved} />)}</ul>
    </Card>
  );
}
