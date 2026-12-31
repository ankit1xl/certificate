import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef } from 'react';

GlobalWorkerOptions.workerSrc = workerUrl; // a file of our own site, as the content policy asks

/** The real PDF, drawn on a canvas. The old picture stays until the new one is ready, so nothing flickers. */
export default function Sheet({ file, onReady }) {
  const canvas = useRef(null);
  useEffect(() => {
    let stopped = false; let task;
    (async () => {
      task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false });
      const page = await (await task.promise).getPage(1);
      const viewport = page.getViewport({ scale: 2 });
      const next = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
      await page.render({ canvas: next, viewport }).promise;
      if (stopped) return;
      Object.assign(canvas.current, { width: next.width, height: next.height });
      canvas.current.getContext('2d').drawImage(next, 0, 0);
      onReady();
    })().catch((e) => { if (!stopped) onReady(e); });
    return () => { stopped = true; task?.destroy(); };
  }, [file, onReady]);
  return <canvas ref={canvas} role="img" aria-label="Certificate preview" className="block size-full" />;
}
