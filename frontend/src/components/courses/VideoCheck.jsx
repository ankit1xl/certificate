import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import VideoPlayer from '@/components/lessons/VideoPlayer';
import { clock } from '@/components/lessons/useCountdown';
import { parseVideoLink } from '@/lib/videoLink';

/** Under a video link: can it be tracked, how long is it, and a preview. The preview opens by itself until the length is known. */
export default function VideoCheck({ link, title, seconds, onLength }) {
  const [url, setUrl] = useState(link);
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  const place = useRef(null);
  // A course can have many videos, so a player loads only when its lesson is scrolled into view.
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); seen.disconnect(); } }, { rootMargin: '200px' });
    seen.observe(place.current);
    return () => seen.disconnect();
  }, []);
  useEffect(() => { const t = setTimeout(() => setUrl(link), 600); return () => clearTimeout(t); }, [link]); // wait until typing stops
  if (!url?.trim() || url !== link) return <div ref={place} />;
  const embed = parseVideoLink(url);
  if (!embed) return <div ref={place}><p className="flex gap-2 rounded-md bg-warn-soft p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden /><span><strong>This video cannot be tracked.</strong> Only links to one YouTube or Vimeo video play inside the lesson. Students get a button that opens this link, and they mark the lesson as done themselves, unless you add a quiz.</span></p></div>;
  const show = open || !seconds;
  return (
    <div ref={place} className="max-w-xl space-y-3">
      <p role="status" className="flex gap-2 text-sm">{seconds ? <><CircleCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /><span>Plays inside the lesson. Length: {clock(seconds)}.</span></> : <span className="text-muted">Reading the length of the video. If nothing happens, press play in the preview.</span>}</p>
      {seconds > 0 && <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide preview' : 'Show preview'}</Button>}
      {show && near && <VideoPlayer key={`${embed.provider}-${embed.id}-${embed.hash}`} embed={embed} url={url} title={title} on={{ duration: (s) => { const n = Math.round(s); if (n >= 5 && n !== seconds) { setOpen(true); onLength(n); } } }}
        note="Students will not be able to watch it here either. Check that the video still exists and that its owner allows it on other websites (embedding), or use another link." />}
    </div>
  );
}
