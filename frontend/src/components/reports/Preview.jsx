/* featureos:scheduled-reports-module@1.0.8 */
import { CircleAlert, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Empty, Skeleton } from '@/components/ui';
import { useAction } from '@/lib/hooks';
import EmailFrame from './EmailFrame';
import { saveBase64 } from './files';
import { zoned } from './parts';
import PdfPages from './PdfPages';
import { ticked } from './report';
import usePosted from './usePosted';
import Workbook from './Workbook';

const TABS = [{ value: 'email', label: 'Email' }, { value: 'pdf', label: 'PDF' }, { value: 'xlsx', label: 'Excel' }];
const sizeLabel = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Shows the real email, PDF and workbook for what is on screen, saved or not. savedId: show that saved report with its owner's access instead. */
export default function Preview({ report, recipients, options, nextRun, savedId }) {
  const [kind, setKind] = useState('email');
  const { run, busy } = useAction();
  const { parts, sheets } = ticked(report, options);
  const nothing = !parts.length && !sheets.length && !report.loginHistory;
  const blocked = nothing ? 'Tick a part in step 1 and the preview appears here.' : kind === 'pdf' && !parts.length ? 'Only Excel sheets are ticked, so there is no PDF. Tick a part in step 1 to get one.' : null;
  // Each format keeps its own answer, so switching back is instant.
  const wanted = (k) => (blocked || k !== kind ? null : { ...(savedId ? { id: savedId } : { report }), kind: k });
  const queries = { email: usePosted('/scheduled-reports/preview', wanted('email')), pdf: usePosted('/scheduled-reports/preview', wanted('pdf')), xlsx: usePosted('/scheduled-reports/preview', wanted('xlsx')) };
  const { data, error, loading, retry } = queries[kind];
  const [drawError, setDrawError] = useState(null);
  useEffect(() => { setDrawError(null); }, [data]);
  const off = (kind === 'pdf' && !report.formats.pdf && 'PDF') || (kind === 'xlsx' && !report.formats.xlsx && 'Excel');
  const label = TABS.find((t) => t.value === kind).label;
  const save = () => run(() => saveBase64(kind, data), { name: 'save' });
  return (
    <section aria-label="Preview" className="ui-card min-w-0 rounded-lg border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-1"><h2 className="ui-card-title text-lg font-semibold">Preview</h2><span className="text-sm text-muted">{loading && data ? 'Updating…' : savedId ? 'As it is saved' : 'Updates as you type'}</span></header>
      <div role="group" aria-label="Preview format" className="ui-tabs flex gap-1 border-b border-line px-3">
        {TABS.map((t) => <button key={t.value} type="button" aria-pressed={t.value === kind} onClick={() => setKind(t.value)} className={`ui-tab min-h-11 border-b-2 px-4 font-semibold ${t.value === kind ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text'}`}>{t.label}</button>)}
      </div>
      <p role="status" className="sr-only">{loading || blocked ? '' : error ? `The ${label} preview failed` : `${label} preview is up to date`}</p>
      <div className="p-3" aria-busy={loading}>
        {off && !blocked && <p className="mb-3 rounded-md bg-warn-soft p-3 text-sm text-warn">{off} is not ticked in step 4, so this file will not be sent.</p>}
        {blocked ? <Empty title="Nothing to show yet" text={blocked} />
          : (error || drawError) ? (
            <div role="alert" className="mb-3 rounded-md bg-bad-soft p-4 text-bad"><p className="flex gap-2 font-semibold"><CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />The {label} preview could not be made</p><p className="mt-1 text-sm">{(error ?? drawError).message}</p>
              <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => { setDrawError(null); retry(); }}>Try again</Button>{drawError && <Button size="sm" variant="secondary" icon={Download} onClick={save}>Download the PDF</Button>}</div></div>
          ) : null}
        {!blocked && !data && !error && <div role="status" aria-label={`Making the ${label} preview`} className="space-y-3"><Skeleton className="h-16" /><Skeleton className="h-[28rem]" /></div>}
        {!blocked && data && (
          <div className={loading ? 'opacity-60 transition-opacity' : ''}>
            {kind === 'email' && (
              <div className="overflow-hidden rounded-lg border border-line">
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-line bg-sunken p-3 text-sm">
                  <dt className="text-muted">Subject</dt><dd className="font-semibold break-words">{data.subject}</dd>
                  <dt className="text-muted">From</dt><dd className="break-all">{options.mail.from ?? 'No sender yet: email is not set up'}</dd>
                  <dt className="text-muted">To</dt><dd className="break-all">{recipients.length ? recipients.slice(0, 2).join(', ') + (recipients.length > 2 ? ` and ${recipients.length - 2} more, one email each` : '') : 'Nobody yet'}</dd>
                  {nextRun && <><dt className="text-muted">When</dt><dd>{zoned(nextRun, report.schedule.timezone)}</dd></>}
                </dl>
                <EmailFrame html={data.html} subject={data.subject} />
              </div>
            )}
            {kind === 'pdf' && !drawError && <><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 text-sm break-all text-muted">{data.filename}</span><Button size="sm" variant="secondary" icon={Download} busy={busy === 'save'} onClick={save}>Download</Button></div><PdfPages base64={data.base64} onError={setDrawError} /></>}
            {kind === 'xlsx' && <Workbook name={data.filename} sheets={data.sheets} images={data.images} detail={data.size ? sizeLabel(data.size) : ''} onDownload={save} downloading={busy === 'save'} />}
          </div>
        )}
        {!blocked && data && <p className="mt-3 text-sm text-muted">{typeof data.sample === 'string' ? data.sample : 'This preview uses the numbers from the latest full period. The real email uses the dates it covers.'}</p>}
      </div>
    </section>
  );
}
