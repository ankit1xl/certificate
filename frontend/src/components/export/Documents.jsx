/* featureos:export-anywhere@1.0.1 */
import { ArrowLeft, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { bytes, FORMATS, plural } from './formats';
import { cellText, columnLetter, delimited, markdownBlocks, rangeOf, tint } from './tint';

const PdfDocument = lazy(() => import('./PdfDocument').catch(() => ({ default: () => <p role="alert" className="export-pane p-6">The page viewer could not be loaded. You can still export.</p> })));
const Pane = ({ label, note, className = '', children, ref }) => <div ref={ref} role="region" aria-label={label} tabIndex={0} className={`export-pane ${className}`}>{children}{note}</div>;
const Pieces = ({ line }) => line.map(([cls, text], i) => (cls ? <span key={i} className={`x-${cls}`}>{text}</span> : text));

function Workbook({ view, label, note }) {
  const [sheetAt, setSheetAt] = useState(() => Math.max(view.sheets.findIndex((s) => s.frozenRows), 0)); // the data sheet; the cover sheet comes before it
  const [cell, setCell] = useState([0, 0]);
  const tabs = useRef(null);
  const table = useRef(null);
  const sheet = view.sheets[sheetAt];
  const width = Math.max(...sheet.rows.map((r) => r.length), sheet.columns?.length ?? 0, 1);
  const covered = new Map(); // "row:col" -> span of its merge, or null when another cell covers it
  for (const { top, left, bottom, right } of (sheet.merges ?? []).map(rangeOf)) {
    for (let r = top; r <= bottom; r += 1) for (let c = left; c <= right; c += 1) covered.set(`${r}:${c}`, null);
    covered.set(`${top}:${left}`, { rowSpan: bottom - top + 1, colSpan: right - left + 1 });
  }
  const frozen = sheet.frozenRows ?? 0;
  const active = sheet.rows[cell[0]]?.[cell[1]];
  const openSheet = (i) => { setSheetAt(i); setCell([0, 0]); };
  const move = (e) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = [Math.min(Math.max(cell[0] + step[0], 0), sheet.rows.length - 1), Math.min(Math.max(cell[1] + step[1], 0), width - 1)];
    setCell(next);
    table.current.querySelector(`[data-cell="${next.join(':')}"]`)?.focus();
  };
  const row = (cells, r) => (
    <tr key={r}>
      <td className="x-ref" aria-hidden="true">{r + 1}</td>
      {Array.from({ length: width }, (_, c) => {
        const span = covered.get(`${r}:${c}`);
        if (span === null) return null;
        const value = cells[c];
        const header = r < frozen;
        const Tag = header ? 'th' : 'td';
        const chosen = cell[0] === r && cell[1] === c;
        const align = value?.align ?? (['n', 'd'].includes(value?.t) ? 'right' : 'left');
        return (
          <Tag key={c} {...span} scope={header ? 'col' : undefined} data-cell={`${r}:${c}`} tabIndex={chosen ? 0 : -1} onFocus={() => setCell([r, c])} onClick={(e) => e.currentTarget.focus()}
            className={`${chosen ? 'x-chosen' : ''} ${value?.bold || header ? 'font-bold' : ''}`} style={{ textAlign: align }}>
            {header && sheet.autofilter ? <span className="flex items-center gap-1"><span className="flex-1 truncate">{cellText(value)}</span><ChevronDown className="x-filter" aria-hidden /></span> : cellText(value)}
          </Tag>
        );
      })}
    </tr>
  );
  return (
    <>
      <div className="x-formula"><span className="x-name">{columnLetter(cell[1])}{cell[0] + 1}</span><span className="min-w-0 flex-1 truncate" aria-live="polite">{active?.t === 'n' ? String(active.v) : cellText(active)}</span></div>
      <Pane label={label} note={note} key={sheetAt}>
        <div role="tabpanel" id="export-sheet" aria-labelledby={`export-sheet-${sheetAt}`}>
          <table ref={table} className="x-sheet" onKeyDown={move}>
            <caption className="sr-only">{sheet.name}</caption>
            <colgroup><col style={{ width: 44 }} />{Array.from({ length: width }, (_, c) => <col key={c} style={{ width: Math.round((sheet.columns?.[c]?.width ?? 10) * 7.5 + 12) }} />)}</colgroup>
            <thead>
              <tr aria-hidden="true"><td className="x-ref" />{Array.from({ length: width }, (_, c) => <td key={c} className="x-ref">{columnLetter(c)}</td>)}</tr>
              {sheet.rows.slice(0, frozen).map(row)}
            </thead>
            <tbody>{sheet.rows.slice(frozen).map((r, i) => row(r, i + frozen))}</tbody>
          </table>
        </div>
      </Pane>
      <div ref={tabs} role="tablist" aria-label="Sheets" className="x-tabs" onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step) return;
        const next = (sheetAt + step + view.sheets.length) % view.sheets.length;
        openSheet(next);
        tabs.current.children[next].focus();
      }}>
        {view.sheets.map((s, i) => <button key={s.name} type="button" role="tab" id={`export-sheet-${i}`} aria-controls="export-sheet" aria-selected={i === sheetAt} tabIndex={i === sheetAt ? 0 : -1} onClick={() => openSheet(i)}>{s.name}</button>)}
      </div>
    </>
  );
}

function Delimited({ view, label, note }) {
  const { lines, headerLines } = useMemo(() => delimited(view.text, view.delimiter), [view]);
  return <Pane label={label} note={note}><pre className="x-code">{lines.map((line, i) => <span key={i} className={`x-line ${i < headerLines ? 'x-header' : ''}`}><Pieces line={line} />{'\n'}</span>)}</pre></Pane>;
}

function Code({ view, label, note }) {
  const lines = useMemo(() => tint(view.text, view.language), [view]);
  return <Pane label={label} note={note}><pre className="x-code">{lines.map((line, i) => <span key={i} className="x-line"><Pieces line={line} />{'\n'}</span>)}</pre></Pane>;
}

/** The file's own text. Each entry of the top level can be folded; the text itself is never rewritten once it is indented. */
function Json({ view, label, note }) {
  const [folded, setFolded] = useState(() => new Set());
  const { lines, blocks } = useMemo(() => {
    let { text } = view;
    if (!/^[[{]\r?\n/.test(text)) { try { text = JSON.stringify(JSON.parse(text), null, 2); } catch { /* cut off by the preview limit: shown as it is */ } }
    const all = tint(text, 'json');
    const raw = text.split(/\r?\n/);
    const found = [];
    let start = null;
    raw.forEach((l, i) => {
      if (/^ {2}(?:\S.*)?[[{]$/.test(l)) start = i;
      else if (start !== null && /^ {2}[\]}],?$/.test(l)) { found.push([start, i]); start = null; }
    });
    return { lines: all, blocks: new Map(found) };
  }, [view]);
  const toggle = (i) => setFolded((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; });
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const end = blocks.get(i);
    const shut = folded.has(i);
    out.push(
      <span key={i} className="x-line" style={{ counterSet: `line ${i + 1}` }}>
        {end !== undefined && <button type="button" className="x-fold" aria-expanded={!shut} aria-label={`Entry on line ${i + 1}`} onClick={() => toggle(i)}>{shut ? <ChevronRight aria-hidden /> : <ChevronDown aria-hidden />}</button>}
        <Pieces line={lines[i]} />{shut && <> … <Pieces line={lines[end].map(([c, t]) => [c, t.trim()])} /></>}{'\n'}
      </span>,
    );
    if (shut) i = end;
  }
  return (
    <>
      {blocks.size > 0 && <div className="x-bar"><button type="button" onClick={() => setFolded(new Set(folded.size ? [] : blocks.keys()))}>{folded.size ? 'Expand all' : 'Collapse all'}</button></div>}
      <Pane label={label} note={note}><pre className="x-code">{out}</pre></Pane>
    </>
  );
}

/** Inline Markdown as React elements, never as HTML: escapes, line breaks, bold and code. */
function Inline({ text }) {
  return text.split(/(<br\s*\/?>|\*\*[^*]+\*\*|(?<!\\)`[^`]+(?<!\\)`)/i).map((part, i) => {
    if (/^<br/i.test(part)) return <br key={i} />;
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{unescape(part.slice(2, -2))}</strong>;
    if (/^`.+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>;
    return unescape(part);
  });
}
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#96': '`', '#124': '|' };
const unescape = (s) => s.replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, '$1').replace(/&(amp|lt|gt|quot|#39|#96|#124);/g, (_, n) => NAMED[n]);

function Markdown({ view, label, note }) {
  const [source, setSource] = useState(false);
  const blocks = useMemo(() => markdownBlocks(view.text), [view]);
  return (
    <>
      <div className="x-bar" role="group" aria-label="Show as">
        <button type="button" aria-pressed={!source} onClick={() => setSource(false)}>Rendered</button>
        <button type="button" aria-pressed={source} onClick={() => setSource(true)}>Source</button>
      </div>
      {source ? <Code view={{ text: view.text, language: 'text' }} label={label} note={note} /> : (
        <Pane label={label} note={note}>
          <div className="x-prose">
            {blocks.map((b, i) => {
              if (b.type === 'heading') { const H = `h${Math.min(b.level + 2, 6)}`; return <H key={i} data-level={b.level}><Inline text={b.text} /></H>; }
              if (b.type === 'list') return <ul key={i}>{b.items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</ul>;
              if (b.type === 'text') return <p key={i}><Inline text={b.text} /></p>;
              return (
                <table key={i} className="x-grid">
                  <thead><tr>{b.head.map((h, c) => <th key={c} scope="col" style={{ textAlign: b.align[c] }}><Inline text={h} /></th>)}</tr></thead>
                  <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((v, c) => <td key={c} style={{ textAlign: b.align[c] }}><Inline text={v} /></td>)}</tr>)}</tbody>
                </table>
              );
            })}
          </div>
        </Pane>
      )}
    </>
  );
}

/** Scripts, forms, popups and navigation of the page stay off. allow-same-origin only lets us measure its height and hear Escape. */
function Html({ view, label, note, onClose }) {
  const [size, setSize] = useState({ width: '100%', height: 600 });
  const loaded = (e) => {
    const doc = e.currentTarget.contentDocument;
    if (!doc?.documentElement) return;
    setSize({ width: `max(100%, ${doc.documentElement.scrollWidth}px)`, height: doc.documentElement.scrollHeight + 1 });
    doc.addEventListener('keydown', (k) => { if (k.key === 'Escape') onClose(); });
  };
  return <Pane label={label} note={note}><iframe title={label} sandbox="allow-same-origin" srcDoc={view.html} onLoad={loaded} tabIndex={-1} className="block border-0" style={size} /></Pane>;
}

const shown = (v) => (v === null || v === undefined ? <i className="x-null">null</i> : typeof v === 'object' ? JSON.stringify(v) : String(v));
function Parquet({ view, label, note }) {
  return (
    <Pane label={label} note={note} className="p-4">
      <table className="x-grid"><caption>Schema: {plural(view.schema.length, 'columns')}</caption>
        <thead><tr><th scope="col">Column</th><th scope="col">Type</th><th scope="col">Can be empty</th></tr></thead>
        <tbody>{view.schema.map((c) => <tr key={c.column}><th scope="row">{c.column}</th><td className="font-mono">{c.type}</td><td>{c.nullable ? 'Yes' : 'No'}</td></tr>)}</tbody>
      </table>
      <table className="x-grid mt-6"><caption>Rows</caption>
        <thead><tr>{view.schema.map((c) => <th key={c.column} scope="col">{c.column}</th>)}</tr></thead>
        <tbody>{view.rows.map((r, i) => <tr key={i}>{r.map((v, c) => <td key={c} className={typeof v === 'number' ? 'text-right tabular-nums' : ''}>{shown(v)}</td>)}</tr>)}</tbody>
      </table>
    </Pane>
  );
}

function Archive({ view, label, note, onClose }) {
  const [entry, setEntry] = useState(null);
  const list = useRef(null);
  const back = () => { const { path } = entry; setEntry(null); requestAnimationFrame(() => [...list.current?.querySelectorAll('button') ?? []].find((b) => b.dataset.path === path)?.focus()); };
  if (entry) {
    return (
      <>
        <div className="x-bar"><button type="button" autoFocus onClick={back}><ArrowLeft aria-hidden /> Back to the archive</button><span className="truncate">{entry.path}</span></div>
        <Document view={entry.view} label={`${entry.path}, inside ${label}`} note={note} onClose={onClose} />
      </>
    );
  }
  return (
    <Pane label={label} note={note} className="p-4">
      <table ref={list} className="x-grid w-full"><caption>Files in the archive</caption>
        <thead><tr><th scope="col">File</th><th scope="col">Format</th><th scope="col" className="text-right">Size</th></tr></thead>
        <tbody>{view.entries.map((e) => (
          <tr key={e.path}>
            <td>{e.view ? <button type="button" data-path={e.path} className="x-open" onClick={() => setEntry(e)}><FileText aria-hidden />{e.path}</button> : e.path}</td>
            <td>{FORMATS.find((f) => f.value === e.format)?.label ?? 'Text'}</td><td className="text-right tabular-nums">{bytes(e.size)}</td>
          </tr>
        ))}</tbody>
      </table>
    </Pane>
  );
}

const VIEWS = { workbook: Workbook, delimited: Delimited, markdown: Markdown, html: Html, pdf: PdfDocument, parquet: Parquet, archive: Archive };
/** One produced file, drawn the way the application that opens it would draw it. note ends the document. */
export default function Document({ view, ...rest }) {
  const View = VIEWS[view.kind] ?? (view.language === 'json' ? Json : Code);
  return <Suspense fallback={<div role="status" className="export-pane export-wait">Opening the viewer…</div>}><View view={view} {...rest} /></Suspense>;
}
