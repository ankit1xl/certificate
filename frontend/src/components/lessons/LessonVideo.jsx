import { useCallback, useEffect, useRef, useState } from 'react';
import { TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { createWatch, merge, percentOf, resumeAt } from '@/lib/watched';
import VideoPlayer from './VideoPlayer';

const EVERY = 10_000;
const MOST = 50; // ranges in one report

/** Plays a lesson video. While the lesson is open it reports the parts that were played, and the server decides when that is enough. */
export default function LessonVideo({ lesson, url, onResult, onGone }) {
  const { state } = lesson;
  const video = state.video;
  const tracked = Boolean(video) && !state.done;
  const [start] = useState(() => (video && !state.done ? resumeAt(video.ranges, video.durationSeconds) : 0));
  const [watch] = useState(() => createWatch(video?.ranges));
  const [played, setPlayed] = useState({});
  const [offline, setOffline] = useState(false);
  const length = useRef(null);
  const job = useRef({ sending: false, last: '' });
  const latest = useRef({});
  useEffect(() => { latest.current = { tracked, saved: video?.ranges ?? [], onResult, onGone }; });

  const report = useCallback(() => {
    if (!latest.current.tracked || !length.current) return null;
    const durationSeconds = Math.round(length.current);
    const ranges = watch.unsent(latest.current.saved).map(([a, b]) => [a, Math.min(b, durationSeconds)]).filter(([a, b]) => b > a).slice(0, MOST);
    return ranges.length ? { ranges, durationSeconds } : null;
  }, [watch]);
  const send = useCallback(async () => {
    const body = report();
    // What the server refused once (outside its duration) is not sent again and again.
    if (!body || job.current.sending || JSON.stringify(body) === job.current.last) return;
    job.current.sending = true;
    try {
      const { data } = await api.post(`${url}/watch`, body);
      job.current.last = JSON.stringify(body);
      setOffline(false);
      latest.current.onResult(data);
    } catch (error) {
      // Nothing is lost: the parts stay here and go with the next report.
      if (error.status === 404 || error.code === 'LESSON_LOCKED') latest.current.onGone(); else if (error.code !== 'BUSY') setOffline(true);
    } finally { job.current.sending = false; }
  }, [report, url]);

  useEffect(() => {
    const leave = () => { const body = report(); if (body) api.last(`${url}/watch`, body); };
    const hidden = () => { if (document.visibilityState === 'hidden') leave(); };
    const timer = setInterval(send, EVERY);
    window.addEventListener('pagehide', leave);
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(timer); window.removeEventListener('pagehide', leave); window.removeEventListener('online', send); document.removeEventListener('visibilitychange', hidden); send(); };
  }, [report, send, url]);

  const duration = video?.durationSeconds ?? played.duration;
  const percent = video ? Math.max(video.watchedPercent, percentOf(merge([...video.ranges, ...(played.ranges ?? [])]), duration)) : 0;
  const enough = tracked && percent >= video.neededPercent;
  useEffect(() => { if (enough) send(); }, [enough, send]);
  const show = () => setPlayed({ ranges: watch.ranges, duration: length.current });
  return (
    <div className="space-y-3">
      <VideoPlayer embed={lesson.embed} url={lesson.url} title={lesson.title} start={start}
        note={<>It may have been removed, its owner may not allow it on other websites, or your connection blocks it. If it keeps happening, please <TextLink to="/contact">contact the organization</TextLink>.</>}
        on={tracked ? { duration: (s) => { length.current = s; }, time: (s) => { watch.time(s); show(); }, playing: (v) => { watch.playing(v); if (!v) send(); } } : {}} />
      {tracked && <div>
        <p className="mb-1 text-sm"><span className="font-semibold tabular-nums">Watched {percent}%</span> of the {video.neededPercent}% needed</p>
        <div role="progressbar" aria-label="Video watched" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="relative h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /><span aria-hidden className="absolute inset-y-0 w-0.5 bg-text" style={{ left: `${video.neededPercent}%` }} /></div>
        <p className="mt-1.5 text-sm text-muted">Only the parts you really play are counted, so skipping ahead does not help. {state.quiz && !state.quiz.passed ? 'You also need to pass the quiz below.' : 'The lesson finishes by itself.'}</p>
      </div>}
      {tracked && <p role="status" className={offline ? 'rounded-md bg-warn-soft p-3 text-sm' : 'sr-only'}>{offline && 'Your progress could not be saved just now. Keep this page open, we keep trying.'}</p>}
    </div>
  );
}
