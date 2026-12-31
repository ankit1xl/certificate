// featureos:table-standard-format1@1.8.2
import { ArrowDown, ArrowDownUp, ArrowUp, Columns3, GripVertical, Pin, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui';
import Popover, { ToolButton } from './Popover';

const small = 'ui-icon-btn grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-text disabled:opacity-35 aria-pressed:bg-primary-soft aria-pressed:text-primary';

/** Show, hide, reorder and pin columns. Every drag has a button that does the same. */
export function ColumnsMenu({ prefs }) {
  const [dragged, setDragged] = useState(null);
  const [said, setSaid] = useState('');
  const list = useRef(null);
  const { all } = prefs;
  const move = (c, to, edge) => {
    if (to < 0 || to >= all.length) return;
    prefs.move(c.key, to);
    setSaid(`${c.label} moved to position ${to + 1} of ${all.length}`);
    // At either end the pressed button becomes disabled, so focus goes to the one that still works.
    if (edge) requestAnimationFrame(() => list.current?.querySelector(`[data-column="${c.key}"] [data-move="${to === 0 ? 'down' : to === all.length - 1 ? 'up' : edge}"]`)?.focus());
  };
  return (
    <Popover label="Select columns" align="end" className="w-[22rem] max-w-[calc(100vw-1rem)]" trigger={(p) => <ToolButton icon={Columns3} label="Select columns" text="Columns" {...p} />}>
      {() => (
        <div>
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface py-1.5 pr-2 pl-4"><h3 className="font-semibold">Columns</h3><Button size="sm" variant="ghost" icon={RotateCcw} disabled={!prefs.changed} onClick={() => { prefs.reset(); setSaid('Columns reset'); list.current.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }}>Reset</Button></header>
          <ul ref={list} className="p-1.5">
            {all.map((c, i) => (
              <li key={c.key} data-column={c.key} draggable onDragStart={(e) => { setDragged(c.key); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.key); }} onDragEnd={() => setDragged(null)}
                onDragOver={(e) => { if (dragged) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); const from = all.find((x) => x.key === dragged); if (from && from !== c) move(from, i); setDragged(null); }}
                className={`flex items-center gap-1 rounded-md ${dragged === c.key ? 'opacity-50' : ''} ${dragged && dragged !== c.key ? 'hover:bg-primary-soft' : ''}`}>
                <GripVertical className="size-4 shrink-0 cursor-grab text-muted" aria-hidden />
                <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 shrink-0 accent-primary" checked={c.shown} disabled={c.locked} onChange={(e) => prefs.show(c.key, e.target.checked)} /><span className="truncate">{c.label}</span>{c.locked && <span className="text-sm text-muted">always shown</span>}</label>
                <button type="button" className={small} data-move="up" aria-label={`Move ${c.label} up`} title="Move up" disabled={i === 0} onClick={() => move(c, i - 1, 'up')}><ArrowUp className="size-4" aria-hidden /></button>
                <button type="button" className={small} data-move="down" aria-label={`Move ${c.label} down`} title="Move down" disabled={i === all.length - 1} onClick={() => move(c, i + 1, 'down')}><ArrowDown className="size-4" aria-hidden /></button>
                <button type="button" className={small} aria-label={`Pin ${c.label}`} title={c.pinned ? 'Unpin' : 'Pin to the left'} aria-pressed={c.pinned} disabled={!c.shown} onClick={() => prefs.pin(c.key, !c.pinned)}><Pin className="size-4" aria-hidden /></button>
              </li>
            ))}
          </ul>
          <p role="status" className="sr-only">{said}</p>
        </div>
      )}
    </Popover>
  );
}

/** Sorting by several columns, in order of importance. Column headings do the common case. */
export function SortMenu({ columns, sort, onChange }) {
  const free = columns.filter((c) => !sort.some((s) => s.key === c.key));
  const put = (i, next) => onChange(next ? sort.map((s, n) => (n === i ? next : s)) : sort.filter((_, n) => n !== i));
  return (
    <Popover label="Sort" align="end" className="w-[22rem] max-w-[calc(100vw-1rem)]" trigger={(p) => <ToolButton icon={ArrowDownUp} label="Sort" count={sort.length} {...p} />}>
      {() => (
        <div className="space-y-2 p-3">
          <h3 className="font-semibold">Sort by</h3>
          {!sort.length && <p className="text-sm text-muted">The usual order is used. Add a column to change it.</p>}
          {sort.map((s, i) => {
            const label = columns.find((c) => c.key === s.key)?.label ?? s.key;
            return (
              <div key={s.key} className="flex items-center gap-1">
                <select aria-label={`Sort level ${i + 1}`} value={s.key} onChange={(e) => put(i, { ...s, key: e.target.value })} className="ui-input h-10 min-w-0 flex-1 rounded-md border border-field bg-surface px-2">{columns.filter((c) => c.key === s.key || free.includes(c)).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
                <select aria-label={`Direction for ${label}`} value={s.dir} onChange={(e) => put(i, { ...s, dir: e.target.value })} className="ui-input h-10 rounded-md border border-field bg-surface px-2"><option value="asc">Ascending</option><option value="desc">Descending</option></select>
                <button type="button" className={small} aria-label={`Move ${label} up`} title="More important" disabled={i === 0} onClick={() => { const next = [...sort]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; onChange(next); }}><ArrowUp className="size-4" aria-hidden /></button>
                <button type="button" className={small} aria-label={`Remove ${label} from the sort`} title="Remove" onClick={() => put(i)}><Trash2 className="size-4" aria-hidden /></button>
              </div>
            );
          })}
          <div className="flex flex-wrap justify-between gap-2"><Button size="sm" variant="ghost" icon={Plus} disabled={!free.length || sort.length >= 5} onClick={() => onChange([...sort, { key: free[0].key, dir: 'asc' }])}>Add column</Button>{sort.length > 0 && <Button size="sm" variant="ghost" onClick={() => onChange([])}>Clear sort</Button>}</div>
        </div>
      )}
    </Popover>
  );
}
