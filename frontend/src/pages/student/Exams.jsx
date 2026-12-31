import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Details, Empty, Loaded, Modal, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useAction, useApi, useTitle } from '@/lib/hooks';

const BLOCKED = { not_open_yet: 'Not open yet', closed: 'Closed', course_incomplete: 'Complete the course first', no_attempts_left: 'No attempts left' };
export default function Exams() {
  const query = useApi('/students/exams');
  const { run, busy } = useAction();
  const navigate = useNavigate();
  const [exam, setExam] = useState(null);
  useTitle('Exams');
  const start = async (e) => { const r = await run(() => api.post(`/students/exams/${e._id}/start`)); if (r.ok) navigate(`/student/exam/${r.data._id}`); };
  return (
    <><PageHeader title="Exams" />
      <Loaded query={query}>{(list) => (list.length ? <ul className="grid gap-5 md:grid-cols-2">{list.map((e) => (
        <li key={e._id} className="rounded-lg border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{e.title}</h2><p className="text-muted">{e.course.title}</p></div>{e.passed ? <Badge tone="good">Passed</Badge> : e.blocked && <Badge>{BLOCKED[e.blocked]}</Badge>}</div>
          <div className="my-4"><Details items={[['Questions', e.questionCount], ['Time', `${e.durationMinutes} minutes`], ['Pass mark', `${e.passingPercent}%`], ['Attempts', `${e.attemptsUsed} of ${e.maxAttempts} used`], e.bestPercentage !== null && ['Best score', `${e.bestPercentage}%`], e.availableFrom && ['Opens', dateTime(e.availableFrom)], e.availableTo && ['Closes', dateTime(e.availableTo)]]} /></div>
          {e.activeAttempt ? <Button to={`/student/exam/${e.activeAttempt}`}>Continue exam</Button> : !e.blocked && <Button variant={e.passed ? 'secondary' : 'primary'} onClick={() => setExam(e)}>{e.attemptsUsed ? 'Try again' : 'Read instructions'}</Button>}
        </li>
      ))}</ul> : <Card><Empty title="No exams yet" text="Exams for your courses appear here once they are published." /></Card>)}</Loaded>
      {exam && <Modal title={exam.title} onClose={() => setExam(null)}>
        {exam.instructions && <p className="mb-4 whitespace-pre-line">{exam.instructions}</p>}
        <ul className="list-disc space-y-1.5 pl-5"><li>You have {exam.durationMinutes} minutes for {exam.questionCount} questions.</li><li>The clock keeps running if you close the page.</li><li>Your answers are saved as you choose them and sent automatically when time runs out.</li><li>This will use attempt {exam.attemptsUsed + 1} of {exam.maxAttempts}.</li></ul>
        <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setExam(null)}>Not now</Button><Button busy={busy} onClick={() => start(exam)}>Start exam</Button></div>
      </Modal>}
    </>
  );
}
