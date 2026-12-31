// featureos:table-standard-format1@1.8.2
import { CircleAlert, CircleCheck, CircleMinus, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Field, IconButton, Modal } from '@/components/ui';
import { number } from '@/lib/format';

const AT_ONCE = 4;
const ICON = { done: [CircleCheck, 'text-good'], skipped: [CircleMinus, 'text-muted'], failed: [CircleAlert, 'text-bad'] };

/**
 * Runs one change per selected row and says what happened to each.
 * action: { key, label, icon?, text, choice?: { label, options }, skip?(row, choice) => reason, run(row, choice) => Promise }
 */
function BulkDialog({ action, rows, nameOf, onDone, onClose }) {
  const [choice, setChoice] = useState(action.choice ? '' : null);
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const ready = !action.choice || choice !== '';
  const plan = rows.map((row) => ({ row, name: nameOf(row), why: ready ? action.skip?.(row, choice) || null : null }));
  const todo = plan.filter((p) => !p.why);
  const start = async (e) => {
    e.preventDefault();
    setRunning(true);
    const out = plan.map((p) => ({ name: p.name, state: p.why ? 'skipped' : 'waiting', note: p.why }));
    setResults([...out]);
    const queue = plan.map((p, i) => ({ ...p, i })).filter((p) => !p.why);
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (queue.length) {
        const { row, i } = queue.shift();
        try { await action.run(row, choice); out[i] = { ...out[i], state: 'done' }; } catch (err) { out[i] = { ...out[i], state: 'failed', note: err.message }; }
        setResults([...out]);
      }
    }));
    setRunning(false);
    onDone();
  };
  // Rows that could not be changed stay selected, so they can be tried again.
  const finish = () => onClose(results && plan.filter((_, i) => results[i].state === 'failed').map((p) => p.row));
  const count = (s) => results.filter((r) => r.state === s).length;
  return (
    <Modal title={`${action.label}: ${number(rows.length)} selected`} onClose={() => { if (!running) finish(); }}>
      {!results ? (
        <form onSubmit={start} className="space-y-4">
          {action.text && <p className="text-muted">{action.text}</p>}
          {action.choice && <Field label={action.choice.label} as="select" required placeholder="Choose" options={action.choice.options} value={choice} onChange={(e) => setChoice(e.target.value)} />}
          {ready && plan.length > todo.length && <p className="rounded-md bg-sunken p-3 text-sm">{number(plan.length - todo.length)} of {number(plan.length)} will be left as they are: {[...new Set(plan.filter((p) => p.why).map((p) => p.why))].join('; ')}.</p>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => onClose(null)}>Cancel</Button><Button type="submit" disabled={!ready || !todo.length}>{action.label}{ready ? ` (${number(todo.length)})` : ''}</Button></div>
        </form>
      ) : (
        <div className="space-y-4">
          <p role="status" className="font-semibold">{running ? `Working: ${number(plan.length - count('waiting'))} of ${number(plan.length)}` : [`${number(count('done'))} changed`, count('skipped') && `${number(count('skipped'))} left as they were`, count('failed') && `${number(count('failed'))} could not be changed`].filter(Boolean).join(', ')}</p>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line" tabIndex={0} aria-label="Result for each row">
            {results.map((r, i) => { const [Icon, tone] = ICON[r.state] ?? [null, '']; return <li key={i} className="flex items-start gap-2 px-3 py-2">{Icon ? <Icon className={`mt-1 size-4 shrink-0 ${tone}`} aria-hidden /> : <span className="size-4" />}<span className="min-w-0"><span className="break-words">{r.name}</span><span className="block text-sm text-muted">{{ done: 'Changed', waiting: 'Waiting', skipped: 'Left as it was', failed: 'Not changed' }[r.state]}{r.note && `: ${r.note}`}</span></span></li>; })}
          </ul>
          <div className="flex justify-end"><Button disabled={running} onClick={finish}>Done</Button></div>
        </div>
      )}
    </Modal>
  );
}

export default function BulkBar({ selected, total, pageFull, canSelectAll, maxSelect, onSelectAll, selecting, onClear, onKeep, actions, exportButton, nameOf, onChanged }) {
  const [action, setAction] = useState(null);
  const rows = [...selected.values()];
  return (
    <div role="region" aria-label="Selected rows" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-primary-soft px-[var(--pad-cell-x,1.25rem)] py-2">
      <p role="status" className="font-semibold">{number(rows.length)} selected</p>
      {pageFull && canSelectAll && rows.length < Math.min(total, maxSelect) && <Button size="sm" variant="ghost" busy={selecting} onClick={onSelectAll}>{total > maxSelect ? `Select the first ${number(maxSelect)}` : `Select all ${number(total)}`}</Button>}
      <div className="flex flex-wrap items-center gap-2 @2xl:ml-auto">{actions.map((a) => <Button key={a.key} size="sm" variant="secondary" icon={a.icon} onClick={() => setAction(a)}>{a.label}</Button>)}{exportButton}<IconButton label="Clear selection" icon={X} className="size-9" onClick={onClear} /></div>
      {action && <BulkDialog action={action} rows={rows} nameOf={nameOf} onDone={onChanged} onClose={(failed) => { setAction(null); if (failed) onKeep(failed); }} />}
    </div>
  );
}
