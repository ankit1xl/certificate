/* featureos:scheduled-reports-module@1.0.8 */
import { X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Button, Checkbox, ErrorState, Field, IconButton, Modal, Skeleton } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { plural } from './report';

const Rows = () => <div role="status" aria-label="Loading" className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>;

/** Ticks exact people. Nothing changes until "Use these people" is pressed. */
function PeopleDialog({ partner, name, chosen, onSave, onClose, limit }) {
  const [picked, setPicked] = useState(() => new Set(chosen));
  const [search, setSearch] = useState('');
  const [left, setLeft] = useState(false);
  const query = useApi('/scheduled-reports/people', { partner, search: useDeferredValue(search.trim()), left: left || undefined });
  const shown = query.data ?? [];
  const toggle = (ids, on) => setPicked((s) => { const next = new Set(s); for (const id of ids) if (on) next.add(id); else next.delete(id); return next; });
  return (
    <Modal title={name ? `People at ${name}` : 'Choose people'} onClose={onClose}>
      <Field label="Search by name or email" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="mt-2 flex flex-wrap items-center gap-x-4">
        <Checkbox label="Show people who left" checked={left} onChange={(e) => setLeft(e.target.checked)} />
        <Button size="sm" variant="ghost" onClick={() => toggle(shown.map((p) => p._id), true)}>Tick all shown</Button>
        <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>Clear</Button>
      </div>
      <div className="mt-2 h-72 overflow-y-auto rounded-md border border-line px-3" tabIndex={0} role="group" aria-label="People">
        {query.error ? <ErrorState error={query.error} retry={query.reload} /> : !query.data ? <div className="py-3"><Rows /></div>
          : shown.length ? shown.map((p) => <Checkbox key={p._id} label={p.name} hint={p.left ? `${p.email} · Left` : p.email} checked={picked.has(p._id)} onChange={(e) => toggle([p._id], e.target.checked)} />)
            : <p className="py-8 text-center text-muted">Nobody matches.</p>}
      </div>
      <p className="mt-3 text-sm text-muted" role="status">{plural(picked.size, 'person', 'people')} ticked. The list stays exactly as you tick it: people who join later are not added.{picked.size > limit && <span className="block text-bad">A report can cover {limit} picked people at most.</span>}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { onSave([...picked]); onClose(); }}>Use these people</Button></div>
    </Modal>
  );
}

function PartnerRow({ partner, people, onPeople, onRemove, limit }) {
  const [open, setOpen] = useState(false);
  // Picked ids are one flat list, so this partner's own people say which of them belong here.
  const mine = useApi(people.length ? '/scheduled-reports/people' : null, { partner: partner._id, left: true });
  const picked = people.filter((id) => mine.data?.some((p) => p._id === id));
  const total = partner.people === undefined ? 'All people' : `All ${plural(partner.people, 'person', 'people')}`;
  const replace = (ids) => onPeople([...people.filter((id) => !picked.includes(id)), ...ids]);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pl-3">
      <span className="min-w-40 flex-1"><span className="block font-semibold break-words">{partner.name}</span><span className="text-sm text-muted">{people.length && !mine.data ? 'Checking people…' : picked.length ? `${plural(picked.length, 'person', 'people')} picked` : `${total}, including anyone who joins later`}</span></span>
      <Button size="sm" variant="secondary" className="pointer-coarse:min-h-11" disabled={Boolean(people.length && !mine.data)} onClick={() => setOpen(true)}>Choose people</Button>
      {picked.length > 0 && <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={() => replace([])}>Use everyone</Button>}
      <IconButton label={`Remove ${partner.name}`} icon={X} onClick={() => onRemove(picked)} />
      {open && <PeopleDialog partner={partner._id} name={partner.name} chosen={picked} limit={limit} onSave={replace} onClose={() => setOpen(false)} />}
    </li>
  );
}

/** Question A, second half: which partners, and which of their people. names: what is already known about chosen partners. */
export default function About({ about, onChange, options, names, onNames, error }) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const query = useApi(options.usesPartners ? '/scheduled-reports/partners' : null, { search: useDeferredValue(search.trim()) });
  const { scopeWord, scopeWordPlural, limits } = options;
  if (!options.usesPartners) {
    return (
      <div className="mt-3">
        <div className="flex flex-wrap items-center gap-3"><Button variant="secondary" onClick={() => setOpen(true)}>Choose people</Button><span className="text-sm text-muted">{about.people.length ? `${plural(about.people.length, 'person', 'people')} picked` : 'Nobody picked yet'}</span></div>
        {error && <p className="mt-2 text-sm text-bad">{error}</p>}
        {open && <PeopleDialog chosen={about.people} limit={limits.people} onSave={(people) => onChange({ ...about, people })} onClose={() => setOpen(false)} />}
      </div>
    );
  }
  const known = new Map([...names, ...(query.data ?? [])].map((p) => [p._id, p]));
  const toggle = (p, on) => { if (on) { onNames([...names.filter((n) => n._id !== p._id), p]); onChange({ ...about, partners: [...about.partners, p._id] }); } else onChange({ ...about, partners: about.partners.filter((id) => id !== p._id) }); };
  return (
    <div className="mt-3 grid gap-4 rounded-md border border-line p-4">
      <div>
        <Field label={`Find ${scopeWordPlural}`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-line px-3" tabIndex={0} role="group" aria-label={`All ${scopeWordPlural}`}>
          {query.error ? <ErrorState error={query.error} retry={query.reload} /> : !query.data ? <div className="py-3"><Rows /></div>
            : query.data.length ? query.data.map((p) => <Checkbox key={p._id} label={p.name} hint={plural(p.people, 'person', 'people')} checked={about.partners.includes(p._id)} onChange={(e) => toggle(p, e.target.checked)} />)
              : <p className="py-6 text-center text-muted">No {scopeWord} matches.</p>}
        </div>
      </div>
      <div>
        <h4 className="text-sm font-semibold">Chosen {scopeWordPlural} ({about.partners.length} of {limits.partners} at most)</h4>
        {error && <p className="mt-1 text-sm text-bad">{error}</p>}
        {about.partners.length ? <ul className="mt-1 divide-y divide-line rounded-md border border-line">{about.partners.map((id) => (
          <PartnerRow key={id} partner={known.get(id) ?? { _id: id, name: `A ${scopeWord} that no longer exists` }} people={about.people} limit={limits.people} onPeople={(people) => onChange({ ...about, people })}
            onRemove={(picked) => onChange({ ...about, partners: about.partners.filter((p) => p !== id), people: about.people.filter((p) => !picked.includes(p)) })} />
        ))}</ul> : <p className="mt-1 text-sm text-muted">Tick a {scopeWord} above.</p>}
      </div>
    </div>
  );
}
