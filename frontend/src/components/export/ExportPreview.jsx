/* featureos:export-anywhere@1.0.1 */
import { Download, Eye, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Button, IconButton } from '@/components/ui';
import { number } from '@/lib/format';
import Document from './Documents';
import FormatIcon from './FormatIcon';
import { bytes, FORMATS } from './formats';
import './export.css';

const HIDDEN = 'peer absolute inset-0 size-full cursor-[inherit] opacity-0'; // it covers its card, so touch readers and scrolling find it
const CHOICE = 'border border-transparent text-muted peer-enabled:peer-hover:border-field peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:font-semibold peer-checked:text-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:opacity-50';

/** The finished file, above the export dialog. Scope and format are the dialog's own values, shown a second time. data is null while it is built. */
export default function ExportPreview({ name, scopes, scope, format, lockedFormats, items, data, exporting, onScope, onFormat, onExport, onClose }) {
  const dialog = useRef(null);
  useLayoutEffect(() => { const el = dialog.current; el.showModal(); return () => el.close(); }, []);
  // The browser may treat both dialogs as one group, because the file took a while to build, and close them together on Escape.
  useEffect(() => {
    const escape = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onClose]);
  const size = data && `${data.sizeEstimated ? 'about ' : ''}${bytes(data.size)}`;
  const { pages, shownPages } = data?.view ?? {};
  const note = data?.truncated && (
    <p className="export-note">{shownPages < pages ? `Showing the first ${shownPages} pages. The exported file has all ${number(data.totalRows)} rows.`
      : data.shownRows < data.totalRows ? `Showing the first ${number(data.shownRows)} of ${number(data.totalRows)} rows. The exported file has all of them.` : 'Showing the beginning of the file. The exported file has all of it.'}</p>
  );
  return (
    <dialog ref={dialog} aria-labelledby="export-preview-h" onClose={(e) => { if (!e.currentTarget.open) onClose(); }}
      className="export-shell m-auto h-dvh max-h-none w-screen max-w-none overflow-hidden bg-bg p-0 text-text min-[601px]:h-[min(92dvh,1000px)] min-[601px]:w-[min(1200px,calc(100vw-2rem))] min-[601px]:rounded-[14px] min-[601px]:border min-[601px]:border-line">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2.5 py-1.5 pr-2 pl-4"><Eye className="size-5 shrink-0 text-muted" aria-hidden /><h2 id="export-preview-h" className="min-w-0 flex-1 truncate text-lg font-semibold">{name} — preview</h2><IconButton label="Close preview" icon={X} onClick={onClose} /></div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pb-2">
          <div role="radiogroup" aria-label="What to export" className="flex flex-wrap gap-1.5">
            {scopes.map((s) => (
              <label key={s.value} className={`relative ${s.disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                <input type="radio" name="preview-scope" value={s.value} checked={scope === s.value} disabled={s.disabled} onChange={() => onScope(s.value)} className={HIDDEN} />
                <span className={`flex min-h-8 items-center gap-1.5 rounded-full px-3 text-sm max-[900px]:min-h-10 ${CHOICE}`}>{s.label}{s.count !== undefined && <span className="tabular-nums">{number(s.count)}</span>}</span>
              </label>
            ))}
          </div>
          <p className="text-sm tabular-nums text-muted">{items}</p>
        </div>

        <div role="radiogroup" aria-label="Format" className="flex shrink-0 scroll-px-5 gap-1.5 overflow-x-auto px-4 pt-1 pb-3">
          {FORMATS.map((f) => (
            <label key={f.value} className="group relative min-w-[84px] flex-1 cursor-pointer has-disabled:cursor-not-allowed">
              <input type="radio" name="preview-format" value={f.value} checked={format === f.value} disabled={Boolean(lockedFormats[f.value])} aria-describedby={lockedFormats[f.value] ? `export-locked-${f.value}` : undefined} onChange={() => onFormat(f.value)} className={HIDDEN} />
              <span className={`flex h-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-[13px] whitespace-nowrap ${CHOICE}`}><FormatIcon format={f} locked={Boolean(lockedFormats[f.value])} />{f.label}</span>
            </label>
          ))}
        </div>

        <p className="export-file" role="status">{data ? <><b>{data.filename}</b>{data.facts.map((f) => ` · ${f}`)}</> : 'Preparing the file…'}</p>
        <div className="export-document" aria-busy={!data}>
          {data ? <Document key={data.token ?? data.filename} view={data.view} label={data.filename} note={note} onClose={onClose} /> : <div className="export-pane export-wait"><span>Building the real file, so what you see is what you get.</span></div>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <p className="min-w-0 flex-1 basis-60 text-sm break-words text-muted">{data && <>{data.filename} · {size} · {data.shownRows < data.totalRows ? 'the first rows of the exact file Export writes' : 'this is the exact file Export writes'}</>}</p>
          <Button icon={Download} disabled={!data} busy={exporting} onClick={onExport} className="max-[600px]:w-full">{exporting || !data ? 'Preparing…' : 'Export…'}</Button>
        </div>
      </div>
    </dialog>
  );
}
