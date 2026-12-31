/* featureos:scheduled-reports-module@1.0.8 */
import { useState } from 'react';
import { Button, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi, useTitle } from '@/lib/hooks';
import SharedShell from './SharedShell';

/** Links that ask for permission share the address of report links and start with this word. */
export const isConfirm = (token) => token.startsWith('confirm-');

const FACES = {
  closed: ['There is nothing to confirm', 'This organization is no longer active here, so it cannot send you reports.'],
  expired: ['This link has expired', 'If they ask again, use the link in the newest email. Until then nothing is sent to you.'],
};

/** Opening this page changes nothing: mail scanners open links too. Only a button answers. */
export default function ConfirmAddress({ token }) {
  const url = `/report-links/confirm/${encodeURIComponent(token)}`;
  const ask = useApi(url);
  const [state, setState] = useState({ busy: null, error: null, answer: null });
  useTitle('Report emails');
  const answer = async (name, path) => {
    setState((s) => ({ ...s, busy: name, error: null }));
    try { const r = await api.post(path); setState({ busy: null, error: null, answer: r.data.state }); }
    catch (error) { setState((s) => ({ ...s, busy: null, error })); }
  };
  const yes = (label) => <Button busy={state.busy === 'yes'} onClick={() => answer('yes', url)}>{label}</Button>;
  const d = ask.data;
  const now = state.answer ?? d?.state;
  const who = <strong className="break-words">{d?.organization}</strong>;
  const face = FACES[ask.error?.details?.state] ?? ([404, 422].includes(ask.error?.status) ? ['This link does not work', 'It may have been cut short when it was copied, or a newer email replaced it. Use the link in the newest email.'] : null);
  return (
    <SharedShell narrow product={d?.product} chip="Report emails">
      {ask.loading ? <div role="status" aria-label="Loading"><Skeleton className="h-40" /></div>
        : face ? <><h1 className="text-2xl font-semibold">{face[0]}</h1><p className="mt-2 text-muted">{face[1]}</p></>
          : ask.error ? <div role="alert"><h1 className="text-2xl font-semibold">This page could not be loaded</h1><p className="mt-2 text-muted">{ask.error.message}</p><Button className="mt-5" onClick={ask.reload}>Try again</Button></div>
            : (
              <>
                {now === 'open' && <><h1 className="text-2xl font-semibold">Do you want reports from {d.organization}?</h1><p className="mt-2">{who} would like to email reports to <strong className="break-all">{d.email}</strong>. If you agree, every report they add you to is sent there until you stop it. Each email has a link to stop.</p></>}
                {now === 'confirmed' && <div role="status"><h1 className="text-2xl font-semibold">Your address is confirmed</h1><p className="mt-2">{who} can now send reports to <strong className="break-all">{d.email}</strong>. The next one arrives on its normal day.</p></div>}
                {now === 'stopped' && <div role="status"><h1 className="text-2xl font-semibold">You will not get these reports</h1><p className="mt-2">{who} cannot send reports to <strong className="break-all">{d.email}</strong>, and will not ask you again.</p></div>}
                {state.error && <p role="alert" className="mt-4 rounded-md bg-bad-soft p-3 text-bad">Your answer was not saved: {state.error.message}</p>}
                <div className="mt-6 flex flex-wrap gap-2">
                  {now === 'open' && yes('Yes, send me reports')}
                  {now === 'stopped' && yes('Get these reports after all')}
                  {now !== 'stopped' && <Button variant="secondary" busy={state.busy === 'no'} onClick={() => answer('no', `${url}/stop`)}>{now === 'open' ? 'No, and do not ask again' : 'Stop these reports'}</Button>}
                </div>
              </>
            )}
    </SharedShell>
  );
}
