import { CircleCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { clock, useCountdown } from './useCountdown';

export default function LessonQuiz({ lesson, url, at, onResult, onGone }) {
  const { quiz } = lesson.state;
  const { run, busy } = useAction();
  const form = useRef(null);
  const [answers, setAnswers] = useState({});
  const [missing, setMissing] = useState(false);
  const [result, setResult] = useState(null);
  const wait = useCountdown(at + quiz.retryInSeconds * 1000);
  if (quiz.passed) return <p className="flex items-center gap-2 font-semibold text-good"><CircleCheck className="size-5 shrink-0" aria-hidden />Quiz passed</p>;
  const send = async (e) => {
    e.preventDefault();
    if (wait) return;
    const open = quiz.questions.find((q) => answers[q._id] === undefined);
    setMissing(Boolean(open));
    if (open) { form.current.querySelector(`input[name="${open._id}"]`)?.focus(); return; }
    const r = await run(() => api.post(`${url}/quiz`, { answers: quiz.questions.map((q) => ({ question: q._id, option: answers[q._id] })) }));
    if (r.ok) { setResult(r.data); onResult(r.data); } else if (r.error.status) onGone();
  };
  return (
    <form ref={form} noValidate onSubmit={send} className="space-y-4">
      <div><h4 className="font-semibold">Quiz</h4><p className="text-sm text-muted">{quiz.questions.length === 1 ? 'Answer the question correctly to finish this lesson.' : `Answer all ${quiz.questions.length} questions correctly to finish this lesson.`}</p></div>
      {quiz.questions.map((q, i) => (
        <fieldset key={q._id} className="rounded-md border border-line p-4"><legend className="float-left mb-3 w-full font-semibold break-words">{i + 1}. {q.text}</legend>
          <div className="clear-both space-y-2">{q.options.map((o, n) => (
            <label key={n} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-4 py-2 ${answers[q._id] === n ? 'border-primary bg-primary-soft' : 'border-line hover:bg-sunken'}`}><input type="radio" name={q._id} className="size-4 shrink-0 accent-primary" checked={answers[q._id] === n} onChange={() => { setAnswers({ ...answers, [q._id]: n }); setMissing(false); }} /><span className="min-w-0 break-words">{o}</span></label>
          ))}</div></fieldset>
      ))}
      {missing && <p role="alert" className="text-sm text-bad">Choose an answer for every question.</p>}
      <div role="status">{result && !result.passed && <p className="rounded-md bg-warn-soft p-3"><span className="font-semibold">{result.correct} of {result.total} correct.</span> Go through the lesson again, change your answers and try once more.</p>}</div>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" busy={Boolean(busy)} aria-disabled={wait > 0 || undefined}>Check answers</Button>{wait > 0 && <span role="timer" className="text-sm text-muted tabular-nums">You can try again in {clock(wait)}</span>}</div>
    </form>
  );
}
