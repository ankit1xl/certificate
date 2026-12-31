/* featureos:export-anywhere@1.0.1 */
import { CircleAlert, CircleCheck, Clock, Download, LoaderCircle } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { bytes, plural } from '@/components/export/formats';
import { useExportJob } from '@/components/export/useExportJob';
import { Button, Card, PageHeader, Skeleton } from '@/components/ui';
import { homeFor, useAuth } from '@/context/AuthContext';
import { api, saveBlob } from '@/lib/api';
import { useAction, useTitle } from '@/lib/hooks';

const STATES = {
  running: { icon: LoaderCircle, tone: 'animate-spin text-primary', title: 'Your export is being prepared', text: 'This page updates by itself. You can leave it: we will email you a link when the file is ready.' },
  ready: { icon: CircleCheck, tone: 'text-good', title: 'Your export is ready', text: 'The link works for 24 hours after the file was made.' },
  failed: { icon: CircleAlert, tone: 'text-bad', title: 'Your export could not be finished', text: 'Try again, or choose fewer rows.' },
  expired: { icon: Clock, tone: 'text-muted', title: 'This link has expired', text: 'Export links work for 24 hours. Open the same screen and export it again to get a new file.' },
  missing: { icon: CircleAlert, tone: 'text-bad', title: 'We could not find this export', text: 'It may belong to another account. Sign in with the account that made it, or export it again.' },
};

/** Where the emailed link of a long export lands. */
export default function ExportDownload() {
  useTitle('Your export');
  const { id } = useParams();
  const { user } = useAuth();
  const { job, error } = useExportJob(id);
  const { run, busy } = useAction();
  const refused = error?.status && error.status < 500 && error.status !== 429;
  const status = refused ? (error.status === 410 ? 'expired' : 'missing') : job?.status;
  const state = STATES[status];
  const download = () => run(async () => saveBlob(await api.blob(`/exports/jobs/${id}/download`), job.filename));
  return (
    <>
      <PageHeader title="Your export" />
      <Card className="max-w-2xl">
        {!state ? (
          <div role="status" aria-label="Loading" className="space-y-3"><Skeleton className="h-6 w-56" /><Skeleton className="h-16" />{error && <p className="text-sm text-muted">{error.message} Trying again.</p>}</div>
        ) : (
          <div role="status" className="flex items-start gap-4">
            <state.icon aria-hidden className={`mt-0.5 size-6 shrink-0 ${state.tone}`} />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">{state.title}</h2>
              <p className="mt-1 text-muted">{(status === 'failed' && job.error) || state.text}</p>
              {job?.filename && ['running', 'ready'].includes(status) && (
                <p className="mt-3 font-semibold break-words">{job.filename}<span className="block text-sm font-normal text-muted">{[job.size && bytes(job.size), job.rows != null && plural(job.rows, 'rows')].filter(Boolean).join(' · ')}</span></p>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                {status === 'ready' && <Button icon={Download} busy={Boolean(busy)} onClick={download}>Download</Button>}
                <Button variant="secondary" to={homeFor(user)}>Go to your dashboard</Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
