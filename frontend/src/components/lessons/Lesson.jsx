import { ArrowRight, ChevronDown, CircleCheck, CirclePlay, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import LessonQuiz from './LessonQuiz';
import LessonVideo from './LessonVideo';
import { clock, useCountdown } from './useCountdown';

/** The last step of a lesson: done, a tick, or a button that waits for the reading time. */
function Finish({ lesson, at, inOrder, busy, onDone }) {
  const { state } = lesson;
  const [choice, setChoice] = useState(null); // shown at once, dropped if saving fails
  const wait = useCountdown(at + (state.reading?.remainingSeconds ?? 0) * 1000);
  if (state.done ? state.canUndo : state.manual && !state.reading && !inOrder) return <Checkbox label="Mark as done" checked={choice ?? state.done} disabled={busy} onChange={async (e) => { setChoice(e.target.checked); await onDone(e.target.checked); setChoice(null); }} />;
  if (state.done) return <p className="flex items-center gap-2 font-semibold text-good"><CircleCheck className="size-5 shrink-0" aria-hidden />You finished this lesson</p>;
  if (!state.manual) return null;
  return <div className="flex flex-wrap items-center gap-3"><Button busy={busy} aria-disabled={wait > 0 || undefined} onClick={() => { if (!wait) onDone(true); }}>Mark as done</Button>
    {wait > 0 && <span role="timer" className="text-sm text-muted tabular-nums">Take your time to read. You can mark this as done in {clock(wait)}</span>}</div>;
}

function Content({ lesson, url, onResult, onGone }) {
  if (lesson.type === 'text') return <div className="max-w-prose break-words whitespace-pre-line">{lesson.body}</div>;
  if (lesson.type === 'video' && lesson.embed) return <LessonVideo lesson={lesson} url={url} onResult={onResult} onGone={onGone} />;
  return <Button size="sm" variant="secondary" href={lesson.url}>{lesson.type === 'video' ? 'Watch video' : 'Open material'}</Button>;
}

/** at: when the server's answer arrived, so its waiting times count down from there. */
export default function Lesson({ lesson, number, url, at, inOrder, open, onToggle, next, onNext, onResult, onGone }) {
  const { state } = lesson;
  const { run, busy } = useAction();
  const started = useRef(false);
  const latest = useRef(null);
  useEffect(() => { latest.current = { onResult, onGone }; });
  const start = open && !state.done && !state.locked && (state.video || (state.reading && !state.reading.openedAt) || (!state.manual && !state.open.length)); // the last: everything is proven, but it was not marked as done
  useEffect(() => {
    if (!start || started.current) return;
    started.current = true;
    api.post(`${url}/open`).then((r) => latest.current.onResult(r.data), () => { started.current = false; latest.current.onGone(); });
  }, [start, url]);
  const done = async (value) => {
    const r = await run(() => api.put(url, { done: value }), { success: value ? 'Lesson finished' : 'Lesson opened again' });
    if (r.ok) onResult(r.data); else onGone();
  };
  const title = <span className="min-w-0 flex-1 text-left break-words"><span className="font-semibold">{number}. {lesson.title}</span>
    <span className="block text-sm font-normal text-muted">{state.locked ? `Locked. ${state.open[0]}.` : state.done ? 'Done' : [lesson.type === 'video' ? 'Video' : lesson.type === 'text' ? 'Text' : 'Link', state.quiz && 'quiz'].filter(Boolean).join(' and ')}</span></span>;
  const Icon = state.locked ? Lock : state.done ? CircleCheck : CirclePlay;
  const icon = <Icon className={`mt-0.5 size-5 shrink-0 ${state.done ? 'text-good' : state.locked ? 'text-muted' : 'text-primary'}`} aria-hidden />;
  const id = `lesson-${lesson._id}`;
  if (state.locked) return <li className="flex items-start gap-3 px-2 py-3"><h3 className="contents">{icon}{title}</h3></li>;
  return (
    <li>
      <h3><button type="button" id={id} aria-expanded={open} aria-controls={`${id}-content`} onClick={onToggle} className="flex min-h-11 w-full scroll-mt-4 items-start gap-3 rounded-md px-2 py-3 hover:bg-sunken">{icon}{title}<ChevronDown className={`mt-0.5 size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /></button></h3>
      <div id={`${id}-content`} hidden={!open} className="space-y-5 px-2 pt-2 pb-6">
        {open && <>
          <Content lesson={lesson} url={url} onResult={onResult} onGone={onGone} />
          {state.quiz && <LessonQuiz lesson={lesson} url={url} at={at} onResult={onResult} onGone={onGone} />}
          <Finish lesson={lesson} at={at} inOrder={inOrder} busy={Boolean(busy)} onDone={done} />
          {state.done && next && !next.state.locked && <Button variant="secondary" icon={ArrowRight} className="max-w-full" onClick={onNext}><span className="truncate">Next lesson: {next.title}</span></Button>}
        </>}
      </div>
    </li>
  );
}
