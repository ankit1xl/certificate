/* featureos:export-anywhere@1.0.1 */
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui';

GlobalWorkerOptions.workerSrc = workerUrl; // a file of our own site, as the content policy asks

/** The real pages of the file, scaled to fit. Long files stop at shownPages. */
export default function PdfDocument({ view, label, note }) {
  const [pdf, setPdf] = useState(null);
  const [at, setAt] = useState(1);
  const [page, setPage] = useState(null); // { width, height, text }
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const pane = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    const task = getDocument({ data: Uint8Array.from(atob(view.base64), (c) => c.charCodeAt(0)), useWasm: false });
    task.promise.then(setPdf, () => { if (!task.destroyed) setFailed(true); });
    return () => { task.destroy(); };
  }, [view]);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(pane.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!pdf || !width) return undefined;
    let task; let stopped = false;
    (async () => {
      const p = await pdf.getPage(at);
      const base = p.getViewport({ scale: 1 });
      const scale = Math.min(width / base.width, 1.6);
      const sharp = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = p.getViewport({ scale: scale * sharp });
      const text = (await p.getTextContent()).items.map((i) => i.str).join(' ');
      if (stopped) return;
      const el = canvas.current;
      el.width = viewport.width; el.height = viewport.height;
      setPage({ width: base.width * scale, height: base.height * scale, wide: base.width > base.height, text });
      task = p.render({ canvas: el, viewport });
      await task.promise;
    })().catch((e) => { if (!stopped && e?.name !== 'RenderingCancelledException') setFailed(true); });
    return () => { stopped = true; task?.cancel(); };
  }, [pdf, at, width]);

  const shown = view.shownPages;
  const total = view.pages;
  return (
    <>
      <div role="region" aria-label={label} tabIndex={0} className="export-pane export-desk">
        <div ref={pane} className="mx-auto w-full max-w-[1100px]">
          {failed ? <p role="alert" className="p-6 text-center">The pages could not be drawn here. The exported file is not affected.</p> : (
            <>
              <canvas ref={canvas} role="img" aria-label={`Page ${at} of ${total}, ${page?.wide ? 'landscape' : 'portrait'}`} className="export-paper mx-auto block" style={page ? { width: page.width, height: page.height } : undefined} />
              <p className="sr-only">{page?.text}</p>
            </>
          )}
          {at === shown && note}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 border-t border-line bg-surface py-1 text-sm text-text">
        <IconButton label="Previous page" icon={ChevronLeft} disabled={at <= 1} onClick={() => setAt(at - 1)} className="disabled:opacity-40" />
        <span role="status" className="tabular-nums">Page {at} of {total}</span>
        <IconButton label="Next page" icon={ChevronRight} disabled={at >= shown} onClick={() => setAt(at + 1)} className="disabled:opacity-40" />
      </div>
    </>
  );
}
