/* featureos:scheduled-reports-module@1.0.8 */
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton, Skeleton } from '@/components/ui';

let engine;
/** The PDF engine is large, so it loads only when a PDF is first shown. */
const loadEngine = () => (engine ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  .then(([lib, worker]) => { lib.GlobalWorkerOptions.workerSrc = worker.default; return lib; })
  .catch((e) => { engine = null; throw e; }));
const bytesOf = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** The real PDF, one page at a time, so the page around it keeps the only scrollbar. */
export default function PdfPages({ base64, onError }) {
  const canvas = useRef(null);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const [drawn, setDrawn] = useState(false);
  const [large, setLarge] = useState(false);
  const box = useRef(null);
  const fail = useRef(onError);
  useEffect(() => { fail.current = onError; });

  useEffect(() => {
    let task;
    let gone = false;
    loadEngine().then(async (lib) => {
      if (gone) return;
      task = lib.getDocument({ data: bytesOf(base64), isEvalSupported: false });
      const next = await task.promise;
      if (!gone) { setDoc(next); setPage((p) => Math.min(p, next.numPages)); }
    }).catch(() => { if (!gone) fail.current?.(new Error('The PDF was made, but this browser could not show it. Download it instead.')); });
    return () => { gone = true; setDoc(null); task?.destroy(); };
  }, [base64]);

  useEffect(() => {
    if (!doc) return undefined;
    let job;
    let gone = false;
    (async () => {
      const p = await doc.getPage(Math.min(page, doc.numPages));
      if (gone) return;
      const el = canvas.current;
      const base = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: Math.max(1, (box.current.clientWidth * (large ? 2 : 1) * Math.min(window.devicePixelRatio || 1, 2)) / base.width) });
      el.width = viewport.width;
      el.height = viewport.height;
      job = p.render({ canvas: el, viewport });
      await job.promise;
      const content = await p.getTextContent();
      if (!gone) { setText(content.items.map((t) => t.str).join(' ')); setDrawn(true); }
    })().catch((e) => { if (!gone && e?.name !== 'RenderingCancelledException') fail.current?.(new Error('This page of the PDF could not be drawn. Download the PDF instead.')); });
    return () => { gone = true; job?.cancel(); };
  }, [doc, page, large]);

  const total = doc?.numPages ?? 0;
  return (
    <div>
      <div ref={box} tabIndex={large ? 0 : undefined} role={large ? 'region' : undefined} aria-label={large ? 'PDF page, scrolls sideways' : undefined} className={`relative border border-line bg-white ${large ? 'overflow-x-auto overscroll-x-contain' : ''}`}>
        <canvas ref={canvas} aria-hidden className={`block h-auto ${large ? 'w-[200%] max-w-none' : 'w-full'} ${drawn ? '' : 'invisible'}`} />
        {!drawn && <Skeleton className="absolute inset-0" />}
        <p className="sr-only">Page {page}. {text}</p>
      </div>
      {total > 0 && (
        <div className="mt-2 flex items-center justify-center gap-2 text-sm text-muted">
          {total > 1 && <IconButton label="Previous page" icon={ChevronLeft} aria-disabled={page === 1} className="aria-disabled:opacity-40" onClick={() => setPage((p) => Math.max(1, p - 1))} />}
          <span className="tabular-nums" aria-live="polite">Page {page} of {total}</span>
          {total > 1 && <IconButton label="Next page" icon={ChevronRight} aria-disabled={page === total} className="aria-disabled:opacity-40" onClick={() => setPage((p) => Math.min(total, p + 1))} />}
          <IconButton label={large ? 'Smaller' : 'Larger'} icon={large ? ZoomOut : ZoomIn} onClick={() => setLarge(!large)} />
        </div>
      )}
    </div>
  );
}
