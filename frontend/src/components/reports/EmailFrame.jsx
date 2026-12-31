/* featureos:scheduled-reports-module@1.0.8 */
import { useEffect, useRef, useState } from 'react';

/** The real email. The sandbox allows no scripts; same-origin only lets this page measure its height. */
export default function EmailFrame({ html, subject }) {
  const frame = useRef(null);
  const [height, setHeight] = useState(640);
  useEffect(() => {
    const el = frame.current;
    let watcher;
    const measure = () => {
      const body = el.contentDocument?.body;
      if (!body) return;
      const next = Math.ceil(Math.max(body.scrollHeight, body.getBoundingClientRect().height));
      if (next) setHeight((h) => (Math.abs(h - next) > 1 ? next : h));
    };
    const ready = () => {
      const page = el.contentDocument;
      if (!page?.body) return;
      page.addEventListener('click', (e) => { if (e.target.closest?.('a')) e.preventDefault(); }); // a preview's links lead nowhere yet
      watcher?.disconnect();
      watcher = new ResizeObserver(measure);
      watcher.observe(page.body);
      measure();
    };
    el.addEventListener('load', ready);
    ready();
    return () => { el.removeEventListener('load', ready); watcher?.disconnect(); };
  }, [html]);
  return <iframe ref={frame} title={`Email preview: ${subject}`} srcDoc={html} sandbox="allow-same-origin" scrolling="no" style={{ height }} className="block w-full border-0 bg-white" />;
}
