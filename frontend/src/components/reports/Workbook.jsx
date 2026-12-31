/* featureos:scheduled-reports-module@1.0.8 */
import { Download, FileSpreadsheet } from 'lucide-react';
import { memo, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { formatCell, layoutSheet } from './sheet';
import { plural } from './report';
import Explain from './Explain';
import { PAPER } from './parts';

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

function Cell({ cell, col, span, header, stick, spill }) {
  const text = formatCell(cell);
  const Tag = header ? 'th' : 'td';
  const align = ALIGN[cell?.align] ?? (cell?.t === 'n' ? 'text-right' : 'text-left');
  const long = span?.cols > 1 && cell?.wrap;
  const body = cell?.rich ? cell.rich.map((r, i) => <span key={i} style={{ color: r.color, fontWeight: r.bold ? 600 : undefined }}>{r.text}</span>) : text;
  const pinned = header || stick !== undefined;
  return (
    <Tag scope={header ? 'col' : undefined} colSpan={span?.cols} rowSpan={span?.rows} style={{ background: cell?.fill, color: cell?.color, top: stick, fontSize: cell?.size ? `${(cell.size / 11) * 0.875}rem` : undefined }}
      className={`px-2 py-1 align-top ${cell && (cell.fill || cell.note || !(long || cell.bold)) && stick === undefined ? 'border border-line' : ''} ${align} ${cell?.bold ? 'font-semibold' : 'font-normal'} ${cell?.italic ? 'italic' : ''} ${cell?.wrap || header ? 'whitespace-pre-line [overflow-wrap:anywhere]' : spill ? 'overflow-visible whitespace-nowrap' : 'overflow-hidden text-ellipsis whitespace-nowrap'} ${cell?.t === 'n' ? 'tabular-nums' : ''} ${pinned ? `sticky z-[2] ${header ? 'top-0' : ''} ${cell?.fill ? '' : 'bg-surface'}` : ''}`}>
      {/* Long merged text wraps to the window, so it can be read without scrolling sideways. */}
      {cell?.note ? <Explain about={text} lines={cell.note} className={`${align} max-w-full underline decoration-dotted`}>{body || '–'}</Explain> : long && align === 'text-left' ? <div style={{ maxWidth: `max(12rem, calc(100cqw - ${col ? 17 : 5}rem))` }}>{body}</div> : body}
    </Tag>
  );
}

const Sheet = memo(function Sheet({ sheet, images }) {
  const [open, setOpen] = useState(() => new Set());
  const { widths, blocks } = useMemo(() => layoutSheet(sheet, images), [sheet, images]);
  const total = widths.reduce((a, b) => a + b, 36);
  return (
    <table className="border-collapse text-sm" style={{ width: total, tableLayout: 'fixed' }}>
      <caption className="sr-only">{sheet.title ?? sheet.name}</caption>
      <colgroup><col style={{ width: 36 }} />{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
      <tbody>
        {blocks.map((b) => {
          if (b.kind === 'pictures') {
            return (
              <tr key={b.key}><td colSpan={widths.length + 1} className="p-0">
                <div className="sticky left-0 grid w-[100cqw] gap-2 p-2" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${b.small ? 132 : 250}px), 1fr))` }}>
                  {b.images.map((m) => <img key={`${m.x}:${m.y}`} src={m.src} alt={m.alt ?? m.name ?? 'Chart. The same figures are in the tables below.'} width={m.width} height={m.height} className="h-auto w-full" />)}
                </div>
              </td></tr>
            );
          }
          if (b.kind === 'folded' && !open.has(b.key)) {
            return <tr key={b.key}><td colSpan={widths.length + 1} className="border border-line p-0"><button type="button" aria-expanded={false} className="sticky left-0 min-h-9 px-3 font-semibold text-primary hover:underline pointer-coarse:min-h-11" onClick={() => setOpen((s) => new Set(s).add(b.key))}>+ Show {plural(b.rows.length, 'row')}</button></td></tr>;
          }
          return b.rows.map(({ index, cells, height, header, stick }) => (
            <tr key={index} style={{ height }}>
              <td aria-hidden style={{ top: stick }} className={`bg-sunken px-1 text-center align-top text-xs leading-6 text-muted ${stick === undefined ? 'border border-line' : 'sticky z-[2] shadow-[0_0_0_1px_var(--color-sunken)]'}`}>{index + 1}</td>
              {cells.map((c) => <Cell key={c.col} col={c.col} cell={c.cell} span={c.span} header={header} stick={stick} spill={c.spill} />)}
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
});

/**
 * File bar, one sheet window of fixed height, tabs underneath. Choosing a sheet moves nothing but the tab strip.
 * keep: every sheet stays mounted in its own window and returns to where it was left (the shared page).
 */
export default function Workbook({ name, sheets, images = [], detail, onDownload, downloading, downloadHref, keep }) {
  const id = useId();
  const strip = useRef(null);
  const [chosen, setChosen] = useState(0);
  const active = Math.min(chosen, sheets.length - 1);
  const choose = (i, tab) => {
    setChosen(i);
    // Only the strip's own offset changes. scrollIntoView would move the page as well.
    const s = strip.current;
    const left = tab.offsetLeft - s.offsetLeft;
    if (left < s.scrollLeft) s.scrollLeft = left - 8;
    else if (left + tab.offsetWidth > s.scrollLeft + s.clientWidth) s.scrollLeft = left + tab.offsetWidth - s.clientWidth + 8;
  };
  return (
    <div className="overflow-clip rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2">
        <FileSpreadsheet className="size-5 shrink-0 text-good" aria-hidden />
        <p className="min-w-0 flex-1 text-sm"><span className="block font-semibold break-all">{name}</span><span className="text-muted">{[plural(sheets.length, 'sheet'), detail].filter(Boolean).join(' · ')}</span></p>
        {onDownload && <Button size="sm" variant="secondary" icon={Download} busy={downloading} className="pointer-coarse:min-h-11" onClick={onDownload}>Download</Button>}
        {downloadHref && <a href={downloadHref} download className="inline-flex min-h-9 items-center gap-2 rounded-md border border-field bg-surface px-3 text-sm font-semibold hover:bg-sunken pointer-coarse:min-h-11"><Download className="size-4" aria-hidden />Download</a>}
      </div>
      {sheets[active]?.note && <p className="border-b border-line px-3 py-2 text-sm text-muted">{sheets[active].note}</p>}
      {sheets.map((s, i) => ((keep || i === active) ? (
        <div key={s.name} hidden={i !== active} tabIndex={0} role="region" aria-label={`Sheet: ${s.name}`} style={PAPER}
          className="@container relative h-[min(34rem,70svh)] overflow-auto bg-surface text-text [scrollbar-color:#8593a1_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] focus-visible:-outline-offset-2 sm:h-[34rem]">
          <Sheet sheet={s} images={images.filter((m) => m.sheet === s.name)} />
        </div>
      ) : null))}
      <fieldset className="min-w-0 border-t border-line bg-sunken">
        <legend className="sr-only">Sheets in this workbook</legend>
        <div ref={strip} className="flex gap-1 overflow-x-auto overscroll-x-contain px-2 pb-2">
          {sheets.map((s, i) => (
            <label key={s.name} className="relative flex min-h-10 shrink-0 cursor-pointer items-center rounded-b-md border border-t-0 border-transparent px-3 text-sm font-semibold whitespace-nowrap text-muted hover:text-text has-checked:border-line has-checked:bg-surface has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-primary pointer-coarse:min-h-11">
              <input type="radio" name={`${id}-sheet`} className="absolute inset-0 cursor-pointer opacity-0" checked={i === active} onChange={(e) => choose(i, e.target.parentElement)} />{s.name}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
