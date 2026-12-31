import { RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { connectPlayer, playerSrc, PROVIDER } from '@/lib/video';

/** A YouTube or Vimeo player. on: see connectPlayer. note: what to tell the reader when the video cannot be played. */
export default function VideoPlayer({ embed, url, title, start = 0, on = {}, note }) {
  const frame = useRef(null);
  const latest = useRef(on);
  const [round, setRound] = useState({ n: 0, start });
  const [failed, setFailed] = useState(false);
  useEffect(() => { latest.current = on; });
  useEffect(() => {
    // A blocked or deleted video often says nothing at all. If the player answers late, the message goes away again.
    const slow = setTimeout(() => setFailed(true), 15_000);
    const stop = connectPlayer(frame.current, embed.provider, {
      ready: () => { clearTimeout(slow); setFailed(false); latest.current.ready?.(); },
      playing: (v) => latest.current.playing?.(v), time: (s) => latest.current.time?.(s), duration: (s) => latest.current.duration?.(s),
      error: () => { clearTimeout(slow); setFailed(true); latest.current.playing?.(false); latest.current.error?.(); },
    });
    return () => { clearTimeout(slow); stop(); };
  }, [embed.provider, round]);
  return (
    <div className="space-y-3">
      {/* Our pages send no referrer, and YouTube refuses to play without one. */}
      <iframe key={round.n} ref={frame} src={playerSrc(embed, round.start)} title={`Video: ${title || PROVIDER[embed.provider]}`} referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture" className="block aspect-video w-full rounded-md border border-line bg-sunken" />
      {failed && <div role="alert" className="rounded-md bg-warn-soft p-4">
        <p className="font-semibold">This video cannot be played here</p>
        <p className="mt-1">{note}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="secondary" href={url}>Open it on {PROVIDER[embed.provider]}</Button><Button size="sm" variant="secondary" icon={RotateCw} onClick={() => { setFailed(false); setRound({ n: round.n + 1, start }); }}>Try again</Button></div>
      </div>}
    </div>
  );
}
