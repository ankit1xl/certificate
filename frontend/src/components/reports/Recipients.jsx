/* featureos:scheduled-reports-module@1.0.8 */
import { TriangleAlert, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { addRecipients, plural } from './report';

/** Step 2. Type, paste or pick addresses; whatever could not be added is named with its reason. */
export default function Recipients({ value, onChange, limit, me, error, warning, waiting = [], stopped = [], confirm }) {
  const id = useId();
  const input = useRef(null);
  const [draft, setDraft] = useState('');
  const [problems, setProblems] = useState([]);
  const add = (text) => {
    if (!text.trim()) return;
    const result = addRecipients(value, text, limit);
    setProblems(result.problems);
    setDraft('');
    if (result.list.length !== value.length) onChange(result.list);
  };
  const remove = (address) => { onChange(value.filter((a) => a !== address)); setProblems([]); input.current?.focus(); };
  const note = (a) => (stopped.some((s) => s.email === a) ? 'stopped these emails' : waiting.some((w) => w.email === a) ? 'waiting for confirmation' : null);
  const mine = me && !value.includes(me.toLowerCase());
  return (
    <div>
      <label htmlFor={id} className="ui-label mb-1.5 block text-sm font-semibold">Email addresses</label>
      <div className={`flex flex-wrap items-center gap-2 rounded-md border bg-surface p-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${error ? 'border-bad' : 'border-field'}`}>
        {value.length > 0 && (
          <ul aria-label="People who get this report" className="contents">
            {value.map((a) => (
              <li key={a} className="flex max-w-full items-center rounded bg-sunken pl-2.5 text-sm">
                <span className="min-w-0 py-1"><span className="break-all">{a}</span>{note(a) && <span className="ml-1.5 font-semibold text-warn">{note(a)}</span>}</span>
                <button type="button" aria-label={`Remove ${a}`} onClick={() => remove(a)} className="grid size-9 shrink-0 place-items-center rounded text-muted hover:text-bad pointer-coarse:size-11"><X className="size-4" aria-hidden /></button>
              </li>
            ))}
          </ul>
        )}
        <input id={id} ref={input} value={draft} inputMode="email" autoComplete="off" spellCheck={false} placeholder={value.length ? 'Add another' : 'name@example.com'}
          aria-invalid={error || problems.length ? true : undefined} aria-describedby={`${id}-help`}
          className="h-9 min-w-48 flex-1 bg-transparent px-1.5 text-base outline-none placeholder:text-muted/80 pointer-coarse:h-11"
          onChange={(e) => setDraft(e.target.value)} onBlur={() => add(draft)}
          onPaste={(e) => { const text = e.clipboardData.getData('text'); if (/[\s,;]/.test(text.trim())) { e.preventDefault(); add(`${draft} ${text}`); } }}
          onKeyDown={(e) => {
            if (['Enter', ',', ';'].includes(e.key) || (e.key === ' ' && draft.trim())) { e.preventDefault(); add(draft); }
            else if (e.key === 'Backspace' && !draft && value.length) remove(value.at(-1));
          }} />
      </div>
      <div id={`${id}-help`} className="mt-1.5 space-y-1 text-sm">
        {error && <p className="text-bad">{error}</p>}
        <p className="text-muted">{value.length} of {plural(limit, 'address', 'addresses')}. Paste a whole list at once: commas, semicolons, spaces and new lines all work. People do not need an account.</p>
        {confirm && <p className="text-muted">Everyone except you gets one email first, asking whether they want your reports. Until they say yes on that page, the report skips them. You can add {confirm.newAddresses} new addresses a day.</p>}
      </div>
      {problems.length > 0 && (
        <div role="alert" className="mt-3 rounded-md bg-bad-soft p-3 text-sm text-bad">
          <p className="font-semibold">{plural(problems.length, 'address was', 'addresses were')} not added</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 break-words">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      {mine && <Button size="sm" variant="secondary" className="mt-3" onClick={() => add(me)}>Add me ({me})</Button>}
      {warning && <p className="mt-3 flex gap-2 rounded-md bg-warn-soft p-3 text-sm text-warn"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{warning}</p>}
    </div>
  );
}
