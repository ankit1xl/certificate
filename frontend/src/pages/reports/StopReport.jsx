/* featureos:scheduled-reports-module@1.0.8 */
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import ConfirmAddress, { isConfirm } from '@/components/reports/ConfirmAddress';
import SharedShell from '@/components/reports/SharedShell';
import { Button, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi, useTitle } from '@/lib/hooks';

/** Opening this page changes nothing: mail scanners open links too. Only the buttons do. */
function Stop({ token }) {
  const link = useApi(`/report-links/${encodeURIComponent(token)}`);
  const [state, setState] = useState({ busy: false, error: null, done: null });
  useTitle('Stop these emails');
  const past = link.error?.details;
  const stopped = state.done ? state.done.stopped : Boolean(past?.stopped);
  const sender = state.done?.sender ?? link.data?.sender ?? past?.sender ?? 'this sender';
  const unknown = [404, 422].includes(link.error?.status) || state.error?.status === 404;
  const unreachable = link.error && !unknown && !past;
  const answer = async (what) => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try { const r = await api.post(`/report-links/${encodeURIComponent(token)}/${what}`); setState({ busy: false, error: null, done: r.data }); }
    catch (error) { setState((s) => ({ ...s, busy: false, error })); }
  };
  return (
    <SharedShell narrow product={link.data?.product} chip="Report emails">
      {link.loading ? <div role="status" aria-label="Loading"><Skeleton className="h-40" /></div>
        : unknown ? <><h1 className="text-2xl font-semibold">This link does not work</h1><p className="mt-2 text-muted">It may have been cut short when it was copied. Open the link from the email again.</p></>
          : unreachable ? <div role="alert"><h1 className="text-2xl font-semibold">This page could not be loaded</h1><p className="mt-2 text-muted">{link.error.message}</p><Button className="mt-5" onClick={link.reload}>Try again</Button></div>
            : (
              <>
                {stopped ? <div role="status"><h1 className="text-2xl font-semibold">{state.done && !state.done.already ? 'You will not get these reports again' : 'You already stopped these reports'}</h1><p className="mt-2">No scheduled report from {sender} is sent to you any more, and nobody but you can change that. Other emails are not affected.</p><p className="mt-2 text-muted">Changed your mind? You can start them again here.</p></div>
                  : state.done ? <div role="status"><h1 className="text-2xl font-semibold">You will get these reports again</h1><p className="mt-2">The next report from {sender} that has you on its list is sent to you on its normal day.</p></div>
                    : <><h1 className="text-2xl font-semibold">Stop getting reports from {sender}?</h1>
                      <p className="mt-2">Every scheduled report from {sender} stops{link.data?.sharedWith ? <> for <strong className="break-all">{link.data.sharedWith}</strong></> : ''}, not only this one. Other emails are not affected, and nobody else on the list is changed.</p>
                      <p className="mt-2 text-muted">Links to reports you already received stop working too.</p></>}
                {state.error && <p role="alert" className="mt-4 rounded-md bg-bad-soft p-3 text-bad">Your answer was not saved: {state.error.message}</p>}
                <div className="mt-6 flex flex-wrap gap-2">
                  {stopped ? <Button variant="secondary" busy={state.busy} onClick={() => answer('resume')}>Start them again</Button> : <Button busy={state.busy} onClick={() => answer('stop')}>Stop these reports</Button>}
                  {!stopped && !past && !state.done && <Button variant="secondary" to={`/r/${token}`}>Keep getting them</Button>}
                </div>
              </>
            )}
    </SharedShell>
  );
}

export default function StopReport() {
  const { token } = useParams();
  return isConfirm(token) ? <ConfirmAddress token={token} /> : <Stop token={token} />;
}
