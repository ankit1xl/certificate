import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button, Card, Confirm, Loaded } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi, useTitle } from '@/lib/hooks';

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function Outcome({ attempt }) {
  return (
    <Card><div className="py-6 text-center" role="status">
      <p className="text-muted">{attempt.status === 'auto_submitted' ? 'Time ran out, so your saved answers were sent.' : 'Your answers were sent.'}</p>
      <p className="mt-3 text-5xl font-semibold tabular-nums">{attempt.percentage}%</p>
      <p className={`mt-2 text-xl font-semibold ${attempt.passed ? 'text-good' : 'text-bad'}`}>{attempt.passed ? 'Passed' : 'Not passed'}</p>
      <p className="mt-1 text-muted">{attempt.score} of {attempt.totalMarks} marks. The pass mark is {attempt.passingPercent}%.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2"><Button to="/student/exams">Back to exams</Button>{attempt.passed && <Button variant="secondary" to="/student/certificates">My certificates</Button>}</div>
    </div></Card>
  );
}

function Paper({ attempt, onDone }) {
  const { run, busy } = useAction();
  const [answers, setAnswers] = useState(() => Object.fromEntries(attempt.questions.map((q) => [q._id, q.selectedIndex])));
  const [unsaved, setUnsaved] = useState({});
  const [confirming, setConfirming] = useState(false);
  // Count down against the server's clock, not the student's.
  const [deadline] = useState(() => Date.now() + (new Date(attempt.expiresAt) - new Date(attempt.serverNow)));
  const [left, setLeft] = useState(() => Math.max(0, Math.round((deadline - Date.now()) / 1000)));
  const pending = useRef(Promise.resolve());

  const submit = useCallback(async () => {
    await pending.current;
    const r = await run(() => api.post(`/students/attempts/${attempt._id}/submit`), { name: 'submit' });
    if (r.ok) onDone(r.data);
    return r.ok;
  }, [attempt._id, onDone, run]);

  const save = (questionId, selectedIndex) => {
    setAnswers((a) => ({ ...a, [questionId]: selectedIndex }));
    // One at a time, so a slow earlier choice can never overwrite a later one.
    pending.current = pending.current.then(() => api.put(`/students/attempts/${attempt._id}/answer`, { questionId, selectedIndex }))
      .then(() => setUnsaved((u) => ({ ...u, [questionId]: false })), () => setUnsaved((u) => ({ ...u, [questionId]: true })));
  };
  useEffect(() => {
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { clearInterval(t); submit(); }
    }, 500);
    return () => clearInterval(t);
  }, [deadline, submit]);

  const answered = Object.values(answers).filter((v) => v !== null).length;
  const failed = attempt.questions.filter((q) => unsaved[q._id]);
  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 mb-6 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
        <div className="min-w-0"><h1 className="truncate font-semibold">{attempt.exam.title}</h1><p className="text-sm text-muted">{answered} of {attempt.questions.length} answered</p></div>
        <div className="flex items-center gap-4"><span role="timer" aria-label="Time left" className={`text-2xl font-semibold tabular-nums ${left <= 60 ? 'text-bad' : ''}`}>{clock(left)}</span><Button busy={busy === 'submit'} onClick={() => setConfirming(true)}>Finish exam</Button></div>
        <span className="sr-only" aria-live="assertive">{left === 60 ? 'One minute left' : left === 300 ? 'Five minutes left' : ''}</span>
      </div>
      {failed.length > 0 && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-bad-soft p-3 text-bad"><span>{failed.length === 1 ? 'One answer was' : `${failed.length} answers were`} not saved. Check your connection.</span><Button size="sm" variant="danger" onClick={() => failed.forEach((q) => save(q._id, answers[q._id]))}>Save again</Button></div>}
      <ol className="space-y-5">{attempt.questions.map((q, i) => (
        <li key={q._id}><fieldset className="rounded-lg border border-line bg-surface p-5"><legend className="float-left mb-3 w-full text-lg font-semibold">{i + 1}. {q.text} <span className="text-sm font-normal text-muted">({q.marks} {q.marks === 1 ? 'mark' : 'marks'})</span></legend>
          <div className="clear-both space-y-2">{q.options.map((o, n) => (
            <label key={n} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-4 py-2 ${answers[q._id] === n ? 'border-primary bg-primary-soft' : 'border-line hover:bg-sunken'}`}><input type="radio" name={q._id} className="size-4 accent-primary" checked={answers[q._id] === n} disabled={left === 0} onChange={() => save(q._id, n)} />{o}</label>
          ))}</div></fieldset></li>
      ))}</ol>
      {confirming && <Confirm title="Finish this exam?" text={answered < attempt.questions.length ? `${attempt.questions.length - answered} questions have no answer. You cannot change anything after finishing.` : 'You cannot change your answers after finishing.'} action="Finish exam" busy={busy === 'submit'} onConfirm={submit} onClose={() => setConfirming(false)} />}
    </>
  );
}
export default function TakeExam() {
  const { id } = useParams();
  const query = useApi(`/students/attempts/${id}`);
  const [result, setResult] = useState(null);
  useTitle(query.data?.exam.title);
  return <main className="mx-auto max-w-3xl px-4 pb-16"><Loaded query={query}>{(attempt) => { const final = result ?? (attempt.status !== 'in_progress' && attempt); return final ? <div className="pt-10"><Outcome attempt={final} /></div> : <Paper attempt={attempt} onDone={setResult} />; }}</Loaded></main>;
}
