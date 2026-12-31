/* featureos:export-anywhere@1.0.1 */
import { CircleAlert, CircleCheck, Download, LoaderCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui';
import { useAction } from '@/lib/hooks';
import { api, saveBlob } from '@/lib/api';
import { bytes } from './formats';
import { useExportJob } from './useExportJob';

/** What became of the last export. It stays until it is dismissed, on every page. result: { filename, size, blob } or { filename, jobId } */
export default function ExportToast({ result, onDismiss }) {
  const box = useRef(null);
  const { job, error } = useExportJob(result?.jobId);
  const { run, busy } = useAction();
  useEffect(() => { // a popover sits above any open dialog
    const el = box.current;
    if (result && !el.matches(':popover-open')) el.showPopover();
    if (!result && el.matches(':popover-open')) el.hidePopover();
  }, [result]);

  const refused = error?.status && error.status < 500 && error.status !== 429;
  const status = !result?.jobId ? 'ready' : refused || job?.status === 'expired' ? 'expired' : job?.status ?? 'running';
  const size = result?.size ?? job?.size;
  const download = () => run(async () => saveBlob(result.blob ?? await api.blob(`/exports/jobs/${result.jobId}/download`), result.filename));
  const text = {
    running: ['Your export is being prepared', 'You can leave this page or keep working. We will email you a link when it is ready.'],
    ready: ['Your export is ready', `${result?.filename}${size ? ` · ${bytes(size)}` : ''}`],
    failed: ['Your export could not be finished', job?.error || 'Try again, or choose fewer rows.'],
    expired: ['This export is no longer available', 'Export links work for 24 hours. Export it again to get a new file.'],
  }[status];
  const Icon = { running: LoaderCircle, ready: CircleCheck }[status] ?? CircleAlert;
  return (
    <div ref={box} popover="manual" role="status" className="ui-toast fixed inset-auto right-4 bottom-4 m-0 w-[min(24rem,calc(100vw-2rem))] rounded-[10px] border border-line bg-surface p-4 text-text shadow-2xl">
      {result && (
        <div className="flex items-start gap-3">
          <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${{ running: 'animate-spin text-primary', ready: 'text-good' }[status] ?? 'text-bad'}`} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{text[0]}</p>
            <p className="text-sm break-words text-muted">{text[1]}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {status === 'ready' && <Button size="sm" icon={Download} busy={Boolean(busy)} onClick={download}>Download</Button>}
              {status === 'running' && <Button size="sm" variant="secondary" to={`/exports/${result.jobId}`}>View progress</Button>}
              <Button size="sm" variant="secondary" onClick={onDismiss}>Dismiss</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
