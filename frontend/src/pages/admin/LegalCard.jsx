import { ExternalLink, Scale } from 'lucide-react';
import { useState } from 'react';
import { LEGAL } from '@/components/site/legal';
import { Badge, Button, Card, Checkbox, Field, FormError } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { openPlaces } from '@/lib/legalText';

function LegalForm({ path, page, manage, onSaved }) {
  const { run, busy } = useAction();
  const [text, setText] = useState(page.text);
  const [published, setPublished] = useState(page.published);
  const [error, setError] = useState(null);
  const [, title] = LEGAL[path];
  const places = openPlaces(text);
  const blocked = places.length > 0;
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    const r = await run(() => api.put(`/admin/settings/legal${path}`, { text, published: published && !blocked }));
    if (r.ok) onSaved(); else setError(r.error);
  };
  return (
    <form onSubmit={save}><fieldset disabled={!manage} className="space-y-3 pt-3">
      {blocked && <div className="rounded-md bg-warn-soft p-3 text-sm"><p className="font-semibold text-warn">Fill in before this page can be shown</p><ul className="mt-1 list-disc space-y-1 pl-5">{places.map((p) => <li key={p}>{p}</li>)}</ul></div>}
      <Field as="textarea" rows={14} label={`Text of "${title}"`} hint="Replace every place in [square brackets]. Start a line with ## for a heading and with - for a list item." required maxLength={40_000} value={text} onChange={(e) => setText(e.target.value)} error={error?.code === 'OPEN_PLACES' ? error : undefined} />
      <Checkbox label="Show on the website" hint={blocked ? 'Possible once the places above are filled in' : `At ${path} and in the footer`} disabled={blocked} checked={published && !blocked} onChange={(e) => setPublished(e.target.checked)} />
      {error?.code !== 'OPEN_PLACES' && <FormError error={error} />}
      <div className="flex flex-wrap gap-2">{manage && <Button type="submit" variant="secondary" busy={busy}>Save {title.toLowerCase()}</Button>}{page.published && <Button href={path} target="_blank" rel="noreferrer" variant="ghost" icon={ExternalLink}>Open the page</Button>}</div>
    </fieldset></form>
  );
}
export default function LegalCard({ data, manage, onSaved }) {
  return (
    <Card icon={Scale} title="Legal pages">
      <p>The drafts describe what this software does. Ask a legal adviser to check these texts.</p>
      <div className="mt-4 divide-y divide-line border-y border-line">
        {Object.entries(LEGAL).map(([path, [, title]]) => {
          const page = data.legal[path.slice(1)];
          return <details key={path} className="py-1"><summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-3 py-1 font-semibold">{title}<Badge tone={page.published ? 'good' : 'neutral'}>{page.published ? 'On the website' : page.isDraft ? 'Draft, not shown' : 'Not shown'}</Badge></summary><div className="pb-4"><LegalForm path={path} page={page} manage={manage} onSaved={onSaved} /></div></details>;
        })}
      </div>
    </Card>
  );
}
