/* featureos:scheduled-reports-module@1.0.8 */
import { ArrowDown, ArrowUp, Download, KeyRound } from 'lucide-react';
import { useParams } from 'react-router-dom';
import ConfirmAddress, { isConfirm } from '@/components/reports/ConfirmAddress';
import Explain from '@/components/reports/Explain';
import { zoned } from '@/components/reports/parts';
import SharedShell from '@/components/reports/SharedShell';
import Workbook from '@/components/reports/Workbook';
import { Button, Skeleton } from '@/components/ui';
import { date, number } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';

const SLICE = ['bg-good', 'bg-warn', 'bg-field', 'bg-primary', 'bg-bad'];
const TONE = { ok: 'bg-good', good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', grey: 'bg-field', neutral: 'bg-field' };
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function Tile({ tile }) {
  const { delta } = tile;
  const Icon = delta?.dir === 'up' ? ArrowUp : delta?.dir === 'down' ? ArrowDown : null;
  return (
    <li className="flex flex-col rounded-lg border border-t-4 border-line border-t-primary bg-surface p-4">
      <div className="flex items-start justify-between gap-1"><h3 className="font-semibold">{tile.label}</h3><Explain about={tile.label} lines={tile.panel} /></div>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{tile.figure}</p>
      <p className="mt-1 text-sm text-muted">{tile.meaning}</p>
      {delta && <p className="mt-1 flex flex-wrap items-center gap-1 text-sm">{Icon && <Icon className="size-4" aria-hidden />}<span className="font-semibold">{Icon ? delta.text.replace(/^[↑↓]\s*/, '') : delta.text}</span>{Icon && <span className="sr-only">{delta.dir === 'up' ? 'more' : 'less'}</span>}<span className="text-muted">{delta.versus}</span></p>}
      <p className="mt-3 border-t border-line pt-3 text-sm">{tile.sentence}</p>
    </li>
  );
}

function Standing({ standing }) {
  const slices = standing.parts.filter((s) => s.n > 0);
  const total = slices.reduce((n, s) => n + s.n, 0);
  if (!total) return null;
  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">{standing.caption}</h2>
      <div aria-hidden className="mt-3 flex h-3 overflow-hidden rounded-sm bg-sunken">{slices.map((s, i) => <span key={s.label} className={TONE[s.tone] ?? SLICE[i % SLICE.length]} style={{ width: `${(s.n / total) * 100}%` }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">{slices.map((s, i) => <li key={s.label} className="flex items-center gap-2"><span aria-hidden className={`size-3 ${TONE[s.tone] ?? SLICE[i % SLICE.length]}`} />{s.label} <strong className="tabular-nums">{number(s.n)}</strong></li>)}</ul>
      {standing.alert && <p className="mt-2 text-sm font-semibold text-bad">{standing.alert}</p>}
    </section>
  );
}

function Funnel({ funnel }) {
  const top = funnel.steps[0]?.n;
  if (!top) return null;
  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">{funnel.caption}</h2>
      <ol className="mt-3 space-y-2 text-sm">{funnel.steps.map((s) => <li key={s.label} className="grid grid-cols-[8rem_minmax(0,1fr)_3.5rem] items-center gap-3"><span>{s.label}</span><span aria-hidden className="h-3 bg-sunken"><span className="block h-full bg-primary" style={{ width: `${(s.n / top) * 100}%` }} /></span><strong className="text-right tabular-nums">{number(s.n)}</strong></li>)}</ol>
      {funnel.drop && <p className="mt-3 text-sm font-semibold text-bad">{funnel.drop}</p>}
    </section>
  );
}

function Report({ r }) {
  const groups = [...new Set(r.summary.tiles.map((t) => t.group))];
  const files = [['pdf', 'PDF'], ['xlsx', 'Excel']].filter(([k]) => r.files?.[k]);
  const buttons = files.map(([k, label]) => <a key={k} href={r.files[k].url} download={r.files[k].name} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-field bg-surface px-3 font-semibold hover:bg-sunken"><Download className="size-4" aria-hidden />{label}<span className="text-sm font-normal text-muted">{size(r.files[k].size)}</span></a>);
  return (
    <SharedShell product={r.product} chip="Shared report" actions={buttons}>
      <h1 className="text-3xl font-semibold break-words">{r.title}</h1>
      <p className="mt-2 text-lg">{r.period.label} · {r.covers}</p>
      <p className="mt-1 text-sm break-words text-muted">Sent {zoned(r.sentAt)}{r.sharedWith && <> to {r.sharedWith}</>}</p>
      <p className="mt-5 flex gap-2 rounded-md bg-primary-soft p-3 text-primary"><KeyRound className="mt-1 size-4 shrink-0" aria-hidden /><span>{r.linkNote ?? 'This link is the key: anyone who has it can read this report without signing in.'} It stops working on {date(r.expiresAt)}.</span></p>
      {r.note?.text && <blockquote className="mt-5 border-l-4 border-primary bg-surface p-4"><p className="whitespace-pre-line">{r.note.text}</p><footer className="mt-1 text-sm text-muted">From {r.note.from}</footer></blockquote>}

      {groups.map((g) => (
        <section key={g} className="mt-8"><h2 className="mb-3 text-lg font-semibold">{g}</h2><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{r.summary.tiles.filter((t) => t.group === g).map((t) => <Tile key={t.key} tile={t} />)}</ul></section>
      ))}
      {(r.summary.standing || r.summary.funnel) && <div className="mt-8 grid gap-4 lg:grid-cols-2">{r.summary.standing && <Standing standing={r.summary.standing} />}{r.summary.funnel && <Funnel funnel={r.summary.funnel} />}</div>}

      {r.summary.glance?.length > 0 && (
        <section className="mt-8"><h2 className="mb-3 text-lg font-semibold">At a glance: how each number is worked out</h2>
          <div tabIndex={0} role="region" aria-label="How each number is worked out" className="overflow-x-auto overscroll-x-contain rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[44rem] text-left text-sm"><thead><tr className="border-b border-line bg-sunken">{['Card', 'Figure', 'What it counts', 'How it is worked out'].map((h) => <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{r.summary.glance.map((g) => <tr key={g.card} className="border-b border-line align-top last:border-0"><th scope="row" className="px-4 py-2.5 font-semibold">{g.card}</th><td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{g.figure}</td><td className="px-4 py-2.5">{g.counts}</td><td className="px-4 py-2.5">{g.formula}</td></tr>)}</tbody></table>
          </div></section>
      )}

      {r.sheets?.length > 0 && <section className="mt-8"><h2 className="mb-3 text-lg font-semibold">The workbook</h2><Workbook keep name={r.files?.xlsx?.name ?? r.title} sheets={r.sheets} images={r.images} detail="the same sheets as the Excel file" downloadHref={r.files?.xlsx?.url} /></section>}

      {r.about?.length > 0 && (
        <section className="mt-8"><h2 className="mb-3 text-lg font-semibold">About each part</h2>
          <div className="space-y-3">{r.about.map((a) => (
            <details key={a.key} open className="rounded-lg border border-line bg-surface"><summary className="min-h-11 px-4 py-2.5 font-semibold">{a.label}</summary>
              <div className="border-t border-line p-4 text-sm">{a.sentence && <p className="mb-3 text-base">{a.sentence}</p>}
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_minmax(0,1fr)]">{a.lines.map(([k, v], i) => <div key={`${k}${i}`} className="contents"><dt className="font-semibold">{k}</dt><dd className="break-words whitespace-pre-line max-sm:mb-2">{v}</dd></div>)}</dl>
                {a.columns?.length > 0 && <><h3 className="mt-4 font-semibold">Column guide</h3><dl className="mt-1 grid gap-x-6 gap-y-1 sm:grid-cols-[14rem_minmax(0,1fr)]">{a.columns.map((c) => <div key={c.label} className="contents"><dt>{c.label}</dt><dd className="text-muted max-sm:mb-2">{c.note}</dd></div>)}</dl></>}
              </div></details>
          ))}</div></section>
      )}

      <footer className="mt-10 border-t border-line pt-5 text-sm text-muted">
        <p>You get this because {r.owner ?? 'an admin'} added you to &ldquo;{r.title}&rdquo;. <a className="font-semibold text-primary underline underline-offset-2" href={r.stopUrl}>Stop these emails</a></p>
        <p className="mt-1">Have an account? <a className="font-semibold text-primary underline underline-offset-2" href={r.openUrl ?? '/login'}>Open {r.product}</a></p>
      </footer>
    </SharedShell>
  );
}

function Dead({ title, children }) {
  return <SharedShell narrow chip="Shared report"><h1 className="text-2xl font-semibold">{title}</h1><div className="mt-2 space-y-2">{children}</div><Button variant="secondary" className="mt-6" to="/login">Sign in instead</Button></SharedShell>;
}

/** One send, opened from its email. No menu and no sign-in: the long code in the address is the key. */
function Shared({ token }) {
  const { data, error, reload } = useApi(`/report-links/${encodeURIComponent(token)}`);
  const d = error?.details;
  useTitle(data ? data.subject ?? data.title : error ? 'Report link' : 'Opening report');
  if (data) return <Report r={data} />;
  if (!error) return <SharedShell chip="Shared report"><div role="status" aria-label="Loading the report" className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-64" /></div></SharedShell>;
  if (d?.state === 'expired') return <Dead title="This link has expired"><p>Report links work for {d.days} days. This one, for &ldquo;{d.title}&rdquo;, was sent on {date(d.sentAt)}.</p><p className="text-muted">Ask {d.owner ?? 'the person who set it up'} for a new copy. The next report you get has a fresh link.</p></Dead>;
  if (d?.state === 'stopped') return <Dead title="This link was stopped"><p>You asked to stop getting reports from {d.sender}, so the links to them no longer open.</p><p className="text-muted">Changed your mind? <a className="font-semibold text-primary underline underline-offset-2" href={`/r/${token}/stop`}>Start them again</a></p></Dead>;
  if (d?.state === 'removed') return <Dead title="This link no longer opens"><p>You were taken off the list of &ldquo;{d.title}&rdquo;.</p><p className="text-muted">Ask {d.owner ?? 'the person who set it up'} to add you again.</p></Dead>;
  if (d?.state === 'closed') return <Dead title="This report is closed"><p>{error.message}</p></Dead>;
  if ([404, 422].includes(error.status)) return <Dead title="This link does not work"><p>It may have been cut short when it was copied, or the report is gone. Open the link from the email again.</p></Dead>;
  return <SharedShell narrow chip="Shared report"><div role="alert"><h1 className="text-2xl font-semibold">The report could not be loaded</h1><p className="mt-2 text-muted">{error.message}</p><Button className="mt-5" onClick={reload}>Try again</Button></div></SharedShell>;
}

export default function SharedReport() {
  const { token } = useParams();
  return isConfirm(token) ? <ConfirmAddress token={token} /> : <Shared token={token} />;
}
