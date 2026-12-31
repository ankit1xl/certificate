/* featureos:export-anywhere@1.0.1 */
import { Check, CircleAlert, Download, Eye, Lock, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Field, IconButton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { number } from '@/lib/format';
import ExportPreview from './ExportPreview';
import FormatIcon from './FormatIcon';
import { BUNDLE, bytes, CHOICES, DEFAULTS, estimate, formatOf, FORMATS, optionsFor, plural, SUMMARY_APART } from './formats';

const ROLE = { super_admin: 'Super admin', admin: 'Admin', partner: 'Partner', student: 'Student' };
const SELECTS = [['delimiter', 'Delimiter'], ['encoding', 'Encoding'], ['dateFormat', 'Date format'], ['orientation', 'Page orientation'], ['compression', 'Compression']];
const CARD = 'rounded-lg border border-line bg-surface transition-colors peer-checked:border-primary peer-checked:bg-primary-soft peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary';
const HIDDEN = 'peer absolute inset-0 size-full cursor-[inherit] opacity-0'; // it covers its card, so touch readers and scrolling find it
const final = (error) => error.status >= 400 && error.status < 500 && error.status !== 429; // asking again would get the same answer
const list = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);

function Tick({ label, hint, ...rest }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-1.5 text-sm min-[901px]:min-h-0">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" {...rest} />
      <span>{label}{hint && <span className="block text-[13px] text-muted">{hint}</span>}</span>
    </label>
  );
}
function Notice({ notice }) {
  const box = useRef(null);
  useEffect(() => { box.current.scrollIntoView({ block: 'nearest' }); }, [notice]);
  return (
    <div ref={box} role="alert" className="mb-3 flex gap-2.5 rounded-lg border border-bad bg-bad-soft p-3 text-sm text-bad">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div><p className="font-semibold">{notice.title}</p>{notice.text && <p>{notice.text}</p>}</div>
    </div>
  );
}

/** The contents of the one export dialog. It is mounted fresh for every opening, so nothing survives from the last one. */
export default function ExportDialog({ dialog, request, onDone }) {
  const { source, name, sub, itemsLabel = 'Columns', items = [], ids, lockedFormats = {} } = request;
  const { user } = useAuth();
  const [counts, setCounts] = useState({});
  const scopes = (request.scopes ?? [{ value: 'all', label: `All ${name}` }]).map((s) => {
    const count = s.count ?? (s.value === 'selected' ? ids?.length ?? 0 : counts[s.value]);
    return { ...s, count, disabled: s.value === 'selected' && !count };
  });
  const [scope, setScope] = useState(() => request.scope ?? scopes.find((s) => !s.disabled)?.value);
  const [format, setFormat] = useState(() => (lockedFormats[request.format] ? 'xlsx' : formatOf(request.format).value));
  const open = items.filter((i) => !i.locked);
  const locked = items.filter((i) => i.locked);
  const [picked, setPicked] = useState(() => new Set(open.map((i) => i.key)));
  const [options, setOptions] = useState(DEFAULTS);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null); // 'preview' | 'export'
  const [preview, setPreview] = useState(null); // { data } while the preview is open; data is null while it is being built
  const built = useRef(new Map());
  const running = useRef(null);
  const previewButton = useRef(null);
  const exportButton = useRef(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el.open) el.showModal();
    el.querySelector('input[name="scope"]:checked')?.focus();
    return () => { running.current?.abort(); if (el.open) el.close(); };
  }, [dialog]);

  const bodyFor = (s, f) => ({
    source, scope: s, format: f, columns: open.filter((i) => picked.has(i.key)).map((i) => i.key),
    query: request.query ?? {}, ids: s === 'selected' ? ids ?? [] : [], options: optionsFor(f, options),
  });
  const [about, setAbout] = useState(null);
  useEffect(() => { // which column an Excel file can be split by
    const controller = new AbortController();
    api.get(`/exports/sources/${source}`, null, { signal: controller.signal }).then(({ data }) => setAbout(data)).catch(() => {}); // the option is then left out
    return () => controller.abort();
  }, [source]);
  const enums = about?.groupBy ? about.columns.filter((c) => c.type === 'enum' && picked.has(c.key)) : [];
  const group = enums.find((c) => c.key === about.groupBy.key) ?? enums[0];

  useEffect(() => { // some screens do not know how many rows a scope holds
    const controller = new AbortController();
    for (const s of scopes) {
      if (s.count === undefined) {
        api.post('/exports/count', bodyFor(s.value, 'xlsx'), { signal: controller.signal })
          .then(({ data }) => setCounts((c) => ({ ...c, [s.value]: data.rows }))).catch(() => {}); // the summary then leaves the count out
      }
    }
    return () => controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each opening
  }, []);

  const wasOpen = useRef(false);
  const previewing = Boolean(preview);
  useEffect(() => {
    if (wasOpen.current && !previewing) previewButton.current?.focus();
    wasOpen.current = previewing;
  }, [previewing]);

  const unit = itemsLabel.toLowerCase();
  const problemWith = (f) => (!picked.size ? { title: `Pick at least one ${unit.replace(/s$/, '')}`, text: 'An export with nothing in it is an empty file.' }
    : f === 'zip' && !options.bundle.length ? { at: 'bundle', title: 'Pick at least one format for the archive' } : null);
  const problem = problemWith(format);
  const chosen = formatOf(format);
  const rows = scopes.find((s) => s.value === scope)?.count;
  const uses = (option) => chosen.uses.includes(option);

  const choose = (patch) => { setOptions((o) => ({ ...o, ...patch })); setNotice(null); };
  const chooseFormat = (f) => { setFormat(f); if (f === 'zip') setOptions((o) => ({ ...o, compress: false })); setNotice(null); };
  const toggle = (key, on) => { setPicked((p) => { const next = new Set(p); if (on) next.add(key); else next.delete(key); return next; }); setNotice(null); };

  function begin(what) {
    running.current?.abort();
    running.current = new AbortController();
    setBusy(what);
    setNotice(null);
    return running.current.signal;
  }
  const closePreview = () => { running.current?.abort(); setBusy(null); setPreview(null); };

  async function showPreview(s, f) {
    const refused = problemWith(f);
    if (refused) { closePreview(); setNotice(refused); return; }
    const body = bodyFor(s, f);
    const key = JSON.stringify(body);
    const signal = begin('preview');
    if (preview) setPreview({ data: null });
    try {
      if (preview && !built.current.has(key)) await new Promise((done) => { setTimeout(done, 200); }); // arrow keys pass over formats nobody asked to see
      if (signal.aborted) return;
      if (!built.current.has(key)) built.current.set(key, (await api.post('/exports/preview', body, { signal })).data);
      if (signal.aborted) return;
      setPreview({ data: built.current.get(key) });
      setBusy(null);
    } catch (error) {
      if (signal.aborted) return;
      closePreview();
      setNotice(final(error) ? { title: 'This cannot be exported as it is', text: error.message } : { title: 'The preview could not be built. You can still export.' });
    }
  }
  /** The bytes behind an unchanged preview of every row are used again, so the file is not built twice. */
  async function fetchFile(signal) {
    const body = bodyFor(scope, format);
    const seen = built.current.get(JSON.stringify(body));
    if (seen && seen.shownRows === seen.totalRows) {
      try { return await api.file(`/exports/preview/${seen.token}/download`, { signal }); } catch (error) { if (!final(error)) throw error; }
    }
    return api.file('/exports', { method: 'post', data: body, signal });
  }
  async function submit(e) {
    e?.preventDefault();
    if (busy) return;
    if (problem) { setNotice(problem); return; }
    const signal = begin('export');
    try {
      const { job, ...file } = await fetchFile(signal);
      if (signal.aborted) return;
      onDone(job ?? file);
      dialog.current.close();
    } catch (error) {
      if (signal.aborted) return;
      setBusy(null);
      setPreview(null);
      setNotice({ title: 'The file could not be exported', text: error.message });
      exportButton.current?.focus();
    }
  }

  const summary = useMemo(() => {
    const size = rows != null && picked.size > 0 && (format !== 'zip' || options.bundle.length > 0) && estimate(format, options, rows, picked.size);
    return { size: size ? bytes(size) : null };
  }, [rows, picked, format, options]);

  return (
    <>
      <form onSubmit={submit} noValidate className="flex h-full max-h-[inherit] flex-col">
        <div className="flex items-start gap-4 border-b border-line py-3 pr-3 pl-4 min-[601px]:py-4 min-[601px]:pl-[22px]">
          <div className="min-w-0 flex-1 pt-1">
            <h2 id="export-dialog-h" className="ui-dialog-title text-lg font-semibold">Export</h2>
            <p className="text-sm break-words text-muted">from <b className="font-semibold text-text">{name}</b>{sub && ` · ${sub}`}</p>
          </div>
          <IconButton label="Close" icon={X} onClick={() => dialog.current.close()} />
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto min-[901px]:grid-cols-[minmax(0,540px)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-[18px] p-4 min-[601px]:px-5">
            <section>
              <h3 id="export-scope" className="text-sm font-semibold">What to export</h3>
              <p className="mb-3 text-[13px] text-muted">The current filter travels with the file, so nobody has to guess what they are looking at.</p>
              <div role="radiogroup" aria-labelledby="export-scope" className="grid gap-2.5 min-[601px]:auto-cols-fr min-[601px]:grid-flow-col">
                {scopes.map((s) => (
                  <label key={s.value} className={`relative ${s.disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                    <input type="radio" name="scope" value={s.value} checked={scope === s.value} disabled={s.disabled} onChange={() => { setScope(s.value); setNotice(null); }} className={HIDDEN} />
                    <span className={`flex h-full flex-col px-3 py-2.5 peer-disabled:border-dashed peer-disabled:bg-sunken peer-enabled:peer-hover:border-field ${CARD}`}>
                      <span className="text-sm font-semibold">{s.label}</span>
                      {s.count !== undefined && <span className="text-[13px] tabular-nums text-muted">{plural(s.count, 'rows')}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </section>

            <section>
              <h3 id="export-format" className="text-sm font-semibold">Format</h3>
              <p className="mb-3 text-[13px] text-muted">Pick one. What you get changes with it, as listed below.</p>
              <div role="radiogroup" aria-labelledby="export-format" className="grid grid-cols-2 gap-3 min-[601px]:grid-cols-3">
                {FORMATS.map((f) => (
                  <label key={f.value} className={`group relative ${lockedFormats[f.value] ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                    <input type="radio" name="format" value={f.value} checked={format === f.value} disabled={Boolean(lockedFormats[f.value])} aria-describedby={lockedFormats[f.value] ? `export-locked-${f.value}` : undefined} onChange={() => chooseFormat(f.value)} className={HIDDEN} />
                    <span className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 px-2 py-2.5 peer-checked:font-semibold peer-checked:text-primary peer-checked:inset-ring peer-checked:inset-ring-primary peer-enabled:peer-hover:border-field peer-disabled:text-muted ${CARD}`}>
                      <FormatIcon format={f} locked={Boolean(lockedFormats[f.value])} />
                      <span className="text-sm leading-tight">{f.label}</span>
                    </span>
                  </label>
                ))}
              </div>
              {Object.entries(lockedFormats).map(([f, why]) => <p key={f} id={`export-locked-${f}`} className="mt-2.5 text-[13px] text-muted">{formatOf(f).label}: {why}</p>)}
              <p className="mt-2.5 text-[13px] text-muted">Parquet is typed and columnar: pick it when the file is going into a data warehouse rather than to a person. All (zip) bundles the same rows in several formats at once.</p>
            </section>

            <section className="rounded-lg border border-line bg-bg px-3.5 py-3 text-[13px] text-muted">
              <h3 className="mb-2 font-semibold text-text">What you will get</h3>
              <ul className="grid gap-1">{chosen.get.map((g) => <li key={g} className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-good" strokeWidth={3} aria-hidden /><span>{g}</span></li>)}</ul>
              <p className="mt-2.5 border-t border-dashed border-line pt-2.5">Always: every chosen item in the order shown, full values with nothing cut off, blanks left blank, and nothing your role cannot see.</p>
            </section>
          </div>

          <div className="min-w-0 space-y-[18px] border-t border-line bg-bg p-4 min-[601px]:px-5 min-[901px]:border-t-0 min-[901px]:border-l">
            <section>
              {notice && notice.at !== 'bundle' && <Notice notice={notice} />}
              <div className="flex items-center justify-between gap-3">
                <h3 id="export-items" className="text-sm font-semibold">{itemsLabel}</h3>
                {open.length > 0 && <button type="button" onClick={() => { setPicked(new Set(picked.size ? [] : open.map((i) => i.key))); setNotice(null); }} className="min-h-8 text-sm font-semibold text-primary underline underline-offset-2">{picked.size ? 'Clear all' : 'Select all'}</button>}
              </div>
              <p className="mb-2 text-[13px] tabular-nums text-muted">{picked.size} of {open.length} selected</p>
              <ul aria-labelledby="export-items" className="max-h-[210px] overflow-y-auto rounded-lg border border-line bg-surface px-3 py-1">
                {items.map((i) => (i.locked ? (
                  <li key={i.key} className="flex items-center gap-2.5 py-1.5 text-sm text-muted"><Lock className="size-4 shrink-0 p-px" role="img" aria-label="Locked"><title>Locked</title></Lock><span className="truncate">{i.label}</span></li>
                ) : (
                  <li key={i.key} className="flex items-center gap-2.5 text-sm">
                    <input type="checkbox" id={`export-item-${i.key}`} name="item" value={i.key} checked={picked.has(i.key)} onChange={(e) => toggle(i.key, e.target.checked)} className="size-4 shrink-0 accent-primary" />
                    <label htmlFor={`export-item-${i.key}`} className="min-w-0 flex-1 cursor-pointer truncate py-2.5 min-[901px]:py-1.5">{i.label}</label>
                  </li>
                )))}
              </ul>
              {locked.length > 0 && <p className="mt-2 text-[13px] text-muted">{list(locked.map((i) => i.label))} {locked.length > 1 ? 'are' : 'is'} hidden by your role ({ROLE[user?.role] ?? 'your account'}) and never written.</p>}
            </section>

            <section className="space-y-3">
              <div><h3 className="text-sm font-semibold">Options</h3><p className="text-[13px] text-muted">Only the ones this format understands are shown.</p></div>
              {uses('bundle') && (
                <div role="group" aria-labelledby="export-bundle">
                  {notice?.at === 'bundle' && <Notice notice={notice} />}
                  <p id="export-bundle" className="mb-1 text-sm font-semibold">Formats in the archive</p>
                  {BUNDLE.map((f) => <Tick key={f} name="bundle" value={f} label={`${formatOf(f).label} (${formatOf(f).ext})`} checked={options.bundle.includes(f)} onChange={(e) => choose({ bundle: BUNDLE.filter((b) => (b === f ? e.target.checked : options.bundle.includes(b))) })} />)}
                </div>
              )}
              {SELECTS.filter(([key]) => uses(key)).map(([key, label]) => (key === 'delimiter'
                ? <Field key={key} label={label} as="select" options={CHOICES[key]} value={options.delimiter[format]} onChange={(e) => choose({ delimiter: { ...options.delimiter, [format]: e.target.value } })} />
                : <Field key={key} label={label} as="select" options={CHOICES[key]} value={options[key]} onChange={(e) => choose({ [key]: e.target.value })} />))}
              <div>
                {uses('sheetPerGroup') && group && <Tick name="sheetPerGroup" label={`One sheet per ${group.label.toLowerCase()}`} hint="Each value gets its own tab." checked={options.sheetPerGroup} onChange={(e) => choose({ sheetPerGroup: e.target.checked })} />}
                {uses('cover') && <Tick name="cover" label="Include the filter summary" hint={SUMMARY_APART.includes(format) ? 'It travels as a second text file, so only when the export is compressed.' : 'Who exported, when, and every filter that was applied.'} checked={options.cover} onChange={(e) => choose({ cover: e.target.checked })} />}
                {uses('compress') && <Tick name="compress" label="Compress as .zip" hint="Recommended above 5 MB." checked={options.compress} onChange={(e) => choose({ compress: e.target.checked })} />}
              </div>
            </section>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 min-[601px]:px-[22px]">
          <p className="text-sm text-muted [&_b]:font-semibold [&_b]:tabular-nums [&_b]:text-text">
            {rows !== undefined && <><b>{number(rows)}</b> {rows === 1 ? 'row' : 'rows'} · </>}<b>{picked.size}</b> {picked.size === 1 ? unit.replace(/s$/, '') : unit} · <b>{format === 'zip' ? chosen.label : `${chosen.label} (${chosen.ext})`}</b>{options.compress && ', zipped'}{summary.size && <> · about <b>{summary.size}</b></>}
          </p>
          <div className="flex w-full flex-wrap gap-2.5 min-[601px]:ml-auto min-[601px]:w-auto">
            <Button variant="ghost" className="max-[600px]:hidden" onClick={() => dialog.current.close()}>Cancel</Button>
            <Button ref={previewButton} variant="secondary" icon={Eye} className="max-[600px]:flex-1" aria-haspopup="dialog" disabled={busy === 'export'} busy={busy === 'preview'} aria-disabled={problem ? true : undefined} title={problem?.title} onClick={() => showPreview(scope, format)}>{busy === 'preview' ? 'Preparing…' : `Preview ${chosen.label}`}</Button>
            <Button ref={exportButton} type="submit" icon={Download} className="max-[600px]:flex-1" disabled={busy === 'preview'} busy={busy === 'export'}>{busy === 'export' ? 'Preparing…' : 'Export'}</Button>
          </div>
        </div>
      </form>
      {preview && (
        <ExportPreview name={name} scopes={scopes} scope={scope} format={format} lockedFormats={lockedFormats} items={plural(picked.size, unit)} data={preview.data} exporting={busy === 'export'}
          onScope={(s) => { setScope(s); showPreview(s, format); }} onFormat={(f) => { chooseFormat(f); showPreview(scope, f); }} onExport={() => submit()} onClose={closePreview} />
      )}
    </>
  );
}
