// featureos:table-standard-format1@1.8.2
import { ListFilter, Plus, Trash2, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button, IconButton } from '@/components/ui';
import { useDialog } from '@/lib/hooks';
import { countConditions, hasProblem, isDate, isGroup, isNumeric, isUnused, MAX_CONDITIONS, MAX_DEPTH, needsValue, newCondition, newGroup, OPS, problemOf, toQuery, withIds } from './filters';

const box = 'ui-input h-[var(--control-h,2.75rem)] w-full min-w-0 rounded-md border border-field bg-surface px-3 text-base';
const Select = ({ label, options, ...rest }) => <select aria-label={label} className={box} {...rest}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;

function Choices({ column, value, onChange }) {
  const [find, setFind] = useState('');
  const chosen = Array.isArray(value) ? value : [];
  const options = (column.options ?? []).filter((o) => o.label.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="rounded-md border border-field">
      {column.options?.length > 8 && <div className="border-b border-line p-2"><input type="search" aria-label={`Find in ${column.label}`} placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} className={box} /></div>}
      <div role="group" aria-label={column.label} className="max-h-52 overflow-y-auto px-3 py-1">
        {options.map((o) => <label key={o.value} className="flex min-h-9 cursor-pointer items-center gap-2.5"><input type="checkbox" className="size-4 shrink-0 accent-primary" checked={chosen.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...chosen, o.value] : chosen.filter((v) => v !== o.value))} />{o.label}</label>)}
        {!options.length && <p className="py-2 text-sm text-muted">{find ? 'No match' : 'Nothing to choose from'}</p>}
      </div>
    </div>
  );
}
function Value({ column, condition: c, onChange, invalid }) {
  const { type, label } = column;
  if (!needsValue(c.op)) return null;
  if (type === 'enum') return <Choices column={column} value={c.value} onChange={onChange} />;
  if (type === 'boolean') return <Select label={`${label} value`} value={String(c.value)} onChange={(e) => onChange(e.target.value === '' ? '' : e.target.value === 'true')} options={[['', 'Any'], ...(column.options ?? [{ value: true, label: 'Yes' }, { value: false, label: 'No' }]).map((o) => [String(o.value), o.label])]} />;
  const common = { className: box, 'aria-invalid': invalid || undefined, type: c.op === 'last_days' || isNumeric(type) ? 'number' : isDate(type) ? 'date' : 'text', step: isNumeric(type) ? 'any' : undefined, min: c.op === 'last_days' ? 1 : undefined, maxLength: 200 };
  if (c.op === 'between') {
    const [a = '', b = ''] = Array.isArray(c.value) ? c.value : [];
    return <div className="flex items-center gap-2"><input {...common} aria-label={`${label} from`} value={a} onChange={(e) => onChange([e.target.value, b])} /><span className="text-sm text-muted">and</span><input {...common} aria-label={`${label} to`} value={b} onChange={(e) => onChange([a, e.target.value])} /></div>;
  }
  return <div className="flex items-center gap-2"><input {...common} aria-label={`${label} ${c.op === 'last_days' ? 'days' : 'value'}`} placeholder={type === 'money' ? 'Rupees' : type === 'percent' ? '%' : undefined} value={c.value} onChange={(e) => onChange(e.target.value)} />{c.op === 'last_days' && <span className="text-sm text-muted">days</span>}</div>;
}
/** One rule. With columns it also lets the person choose which column it is about. */
function Condition({ condition: c, column, columns, onChange, onRemove, showErrors }) {
  const problem = showErrors && problemOf(c, column.type);
  // Keep what was typed when the new comparison takes the same kind of value.
  const changeOp = (op) => onChange({ ...c, op, value: (c.op === 'between') === (op === 'between') && (c.op === 'last_days') === (op === 'last_days') ? c.value : '' });
  const wide = column.type === 'enum' || c.op === 'between';
  const remove = onRemove && <IconButton label={`Remove ${column.label} condition`} icon={Trash2} onClick={onRemove} />;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {columns && <span className="min-w-0 basis-[calc(100%-3.25rem)]"><Select label="Column" value={c.field} onChange={(e) => onChange({ ...newCondition(columns.find((x) => x.key === e.target.value)), id: c.id })} options={columns.map((x) => [x.key, x.label])} /></span>}
        {columns && remove}
        {column.type !== 'boolean' && <span className="min-w-0 flex-1 basis-32"><Select label={`${column.label} comparison`} value={c.op} onChange={(e) => changeOp(e.target.value)} options={OPS[column.type] ?? OPS.text} /></span>}
        {!columns && wide && remove}
        {needsValue(c.op) && <div className={wide ? 'min-w-0 basis-full' : 'min-w-0 flex-1 basis-32'}><Value column={column} condition={c} invalid={Boolean(problem)} onChange={(value) => onChange({ ...c, value })} /></div>}
        {!columns && !wide && remove}
      </div>
      {problem && <p role="alert" className="text-sm text-bad">{problem}</p>}
    </div>
  );
}
const Match = ({ value, onChange, label }) => <span className="inline-flex items-center gap-2"><select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="ui-input h-9 rounded-md border border-field bg-surface px-2 font-semibold"><option value="all">all</option><option value="any">any</option></select></span>;

function Group({ group, columns, depth, onChange, onRemove, showErrors, full }) {
  const put = (id, next) => onChange({ ...group, conditions: next ? group.conditions.map((c) => (c.id === id ? next : c)) : group.conditions.filter((c) => c.id !== id) });
  const add = (c) => onChange({ ...group, conditions: [...group.conditions, c] });
  return (
    <fieldset className="min-w-0 rounded-md border border-line bg-bg p-3">
      <legend className="sr-only">Condition group</legend>
      <div className="mb-3 flex items-center justify-between gap-2 text-sm"><span>Match <Match label="Group matches" value={group.match} onChange={(match) => onChange({ ...group, match })} /> of these</span><IconButton label="Remove group" icon={X} onClick={onRemove} /></div>
      <div className="space-y-4">{group.conditions.map((c) => (isGroup(c)
        ? <Group key={c.id} group={c} columns={columns} depth={depth + 1} full={full} showErrors={showErrors} onChange={(n) => put(c.id, n)} onRemove={() => put(c.id)} />
        : <Condition key={c.id} condition={c} columns={columns} column={columns.find((x) => x.key === c.field) ?? columns[0]} showErrors={showErrors} onChange={(n) => put(c.id, n)} onRemove={() => put(c.id)} />))}</div>
      <div className="mt-3 flex flex-wrap gap-1"><Button size="sm" variant="ghost" icon={Plus} disabled={full} onClick={() => add(newCondition(columns[0]))}>Add condition</Button>{depth < MAX_DEPTH && <Button size="sm" variant="ghost" icon={Plus} disabled={full} onClick={() => add(newGroup(columns[0]))}>Add group inside</Button>}</div>
    </fieldset>
  );
}

/** Every filterable column has its own section; groups combine conditions with all or any. Nothing changes until Apply. */
export default function FiltersDrawer({ name, columns, filter, quickFilters, quick, onApply, onClose }) {
  const ref = useRef(null);
  const id = useId();
  const types = Object.fromEntries(columns.map((c) => [c.key, c.type]));
  const [draft, setDraft] = useState(() => { const start = filter ? withIds(filter) : { match: 'all', conditions: [] }; return { ...start, conditions: start.conditions.filter((c) => isGroup(c) || types[c.field]) }; });
  const [simple, setSimple] = useState(quick);
  const [blank, setBlank] = useState(() => Object.fromEntries(columns.map((c) => [c.key, newCondition(c)])));
  const [showErrors, setShowErrors] = useState(false);
  useDialog(ref, onClose);
  const put = (cid, next) => setDraft((d) => ({ ...d, conditions: next ? d.conditions.map((c) => (c.id === cid ? next : c)) : d.conditions.filter((c) => c.id !== cid) }));
  const add = (c) => setDraft((d) => ({ ...d, conditions: [...d.conditions, c] }));
  const active = countConditions(toQuery(draft, types)) + Object.values(simple).filter(Boolean).length;
  const full = countConditions(draft) >= MAX_CONDITIONS;
  const apply = (e) => {
    e.preventDefault();
    if (hasProblem(draft, types)) { setShowErrors(true); requestAnimationFrame(() => ref.current?.querySelector('[aria-invalid=true]')?.focus()); return; }
    onApply({ filter: toQuery(draft, types), quick: simple });
    onClose();
  };
  const clear = () => { setDraft({ match: 'all', conditions: [] }); setSimple({}); setBlank(Object.fromEntries(columns.map((c) => [c.key, newCondition(c)]))); setShowErrors(false); };
  const groups = draft.conditions.filter(isGroup);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="ui-drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md border-l border-line bg-surface p-0 text-text shadow-xl">
      <form noValidate onSubmit={apply} className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5"><h2 id={id} className="ui-dialog-title flex items-center gap-2 text-lg font-semibold"><ListFilter className="size-5" aria-hidden />Filter {name.toLowerCase()}</h2><IconButton label="Close" icon={X} onClick={onClose} /></header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" tabIndex={-1}>
          <p className="mb-2">Show rows that match <Match label="Rows must match" value={draft.match} onChange={(match) => setDraft({ ...draft, match })} /> of these</p>
          {quickFilters.map((f) => (
            <section key={f.name} className="border-t border-line py-4"><label className="block font-semibold">{f.label}
              {f.type === 'date' ? <input type="date" value={simple[f.name] ?? ''} onChange={(e) => setSimple({ ...simple, [f.name]: e.target.value })} className={`${box} mt-2 font-normal`} />
                : <select value={simple[f.name] ?? ''} onChange={(e) => setSimple({ ...simple, [f.name]: e.target.value })} className={`${box} mt-2 font-normal`}><option value="">All</option>{simple[f.name] && !f.options?.some((o) => o.value === simple[f.name]) && <option value={simple[f.name]}>Chosen {f.label.toLowerCase()}</option>}{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}</label></section>
          ))}
          {columns.map((column) => {
            const own = draft.conditions.filter((c) => !isGroup(c) && c.field === column.key);
            const used = own.filter((c) => !isUnused(c)).length;
            const empty = blank[column.key];
            return (
              <section key={column.key} aria-label={column.label} data-filter={column.key} className="border-t border-line py-4">
                <h3 className="mb-2 flex items-center gap-2 font-semibold">{column.label}{used > 0 && <span className="rounded-full bg-primary-soft px-2 text-sm text-primary">{used}</span>}</h3>
                <div className="space-y-3">
                  {/* One list, so the first character typed does not replace the field being typed in. */}
                  {(own.length ? own : [empty]).map((c) => <Condition key={c.id} condition={c} column={column} showErrors={showErrors} onRemove={own.length ? () => put(c.id) : undefined}
                    onChange={(n) => { if (own.length) put(c.id, n); else if (isUnused(n) || full) setBlank({ ...blank, [column.key]: n }); else { add(n); setBlank({ ...blank, [column.key]: newCondition(column) }); } }} />)}
                  {used > 0 && used === own.length && column.type !== 'boolean' && <Button size="sm" variant="ghost" icon={Plus} disabled={full} onClick={() => add(newCondition(column))}>Add another</Button>}
                </div>
              </section>
            );
          })}
          {columns.length > 0 && <section aria-label="Condition groups" className="border-t border-line py-4">
            <h3 className="font-semibold">Condition groups</h3><p className="mb-3 text-sm text-muted">Combine columns, for example one of two statuses or a date.</p>
            <div className="space-y-3">{groups.map((g) => <Group key={g.id} group={g} columns={columns} depth={2} full={full} showErrors={showErrors} onChange={(n) => put(g.id, n)} onRemove={() => put(g.id)} />)}</div>
            <Button size="sm" variant="secondary" icon={Plus} className="mt-3" disabled={full} onClick={() => add(newGroup(columns[0]))}>Add group</Button>
            {full && <p className="mt-2 text-sm text-muted">A filter can have at most {MAX_CONDITIONS} conditions.</p>}
          </section>}
        </div>
        <footer className="flex items-center justify-between gap-2 border-t border-line px-5 py-3"><Button variant="ghost" disabled={!active && !draft.conditions.length} onClick={clear}>Clear all</Button><span className="flex gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">{active ? `Apply (${active})` : 'Apply'}</Button></span></footer>
      </form>
    </dialog>
  );
}
