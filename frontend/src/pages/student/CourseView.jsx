import { CircleCheck, CircleDashed, CircleX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import Lesson from '@/components/lessons/Lesson';
import { Card, Empty, Loaded, PageHeader, Progress, Status, TextLink } from '@/components/ui';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

/** One lesson is open at a time. It stays open when it finishes by itself, so a playing video is never cut off. */
function Lessons({ lessons, base, at, inOrder, onResult, onGone }) {
  const [openId, setOpenId] = useState(() => lessons.find((m) => !m.state.done && !m.state.locked)?._id ?? null);
  const [moved, setMoved] = useState(null);
  useEffect(() => {
    if (!moved) return;
    const el = document.getElementById(`lesson-${moved}`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'start' });
  }, [moved]);
  // Said once per change, never every second.
  const finished = lessons.filter((m) => m.state.done).length;
  const [first] = useState(finished);
  return (
    <>
      <p role="status" className="sr-only">{finished !== first && `${finished} of ${lessons.length} lessons finished`}</p>
      <ol className="-mx-2 divide-y divide-line">{lessons.map((m, i) => (
        <Lesson key={m._id} lesson={m} number={i + 1} url={`${base}/${m._id}`} at={at[m._id] ?? at.all} inOrder={inOrder}
          open={openId === m._id} onToggle={() => setOpenId(openId === m._id ? null : m._id)} next={lessons[i + 1]} onNext={() => { setOpenId(lessons[i + 1]._id); setMoved(lessons[i + 1]._id); }}
          onResult={(r) => onResult(m, r)} onGone={onGone} />
      ))}</ol>
    </>
  );
}

export default function CourseView() {
  const { id } = useParams();
  const query = useApi(`/students/courses/${id}`);
  const { data, reload } = query;
  // Answers that arrived after the page was loaded. They end when the page data is loaded again.
  const [news, setNews] = useState({ of: null });
  const shown = useRef(null);
  useEffect(() => { shown.current = data; });
  const loadedAt = useMemo(() => (data ? Date.now() : 0), [data]);
  useTitle(data?.enrollment.course.title);
  const live = news.of === data ? news : { states: {}, at: {} };
  const take = (lesson, r) => {
    setNews((n) => {
      const old = n.of === shown.current ? n : { states: {}, at: {} };
      return { of: shown.current, states: { ...old.states, [lesson._id]: r.state }, at: { ...old.at, [lesson._id]: Date.now() }, progressPercent: r.progressPercent, status: r.status };
    });
    if (r.state.done !== lesson.state.done) reload(); // opens the next lesson and refreshes the certificates
  };
  return <Loaded query={query}>{({ enrollment: e, goals }) => {
    const c = e.course;
    const lessons = c.materials.map((m) => ({ ...m, state: live.states[m._id] ?? m.state }));
    return (
      <>
        <PageHeader title={c.title} text={c.summary} back={{ to: '/student/courses', label: 'My courses' }}><Status of={STATUS.enrollment} value={live.status ?? e.status} /></PageHeader>
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <Card title="Lessons">
            {(live.status ?? e.status) === 'completed' && lessons.some((m) => !m.state.done) && <p className="mb-4 rounded-md bg-good-soft p-3"><strong>You have completed this course.</strong> The lessons below are still here for you{c.learning?.inOrder ? ', one after the other' : ''}.</p>}
            {lessons.length ? <Lessons lessons={lessons} base={`/students/courses/${id}/materials`} at={{ ...live.at, all: loadedAt }} inOrder={Boolean(c.learning?.inOrder)} onResult={take} onGone={reload} />
              : <Empty title="No lessons have been added" text="This course may run through live sessions." />}
          </Card>
          <div className="space-y-6">
            <Card title="Your progress"><div className="space-y-4"><Progress value={live.progressPercent ?? e.progressPercent} label="Lessons" />{c.eligibility.attendance.totalSessions > 0 && <Progress value={e.attendancePercent} label={`Attendance (${e.sessionsAttended} of ${c.eligibility.attendance.totalSessions})`} />}</div></Card>
            <Card title="Certificates">{goals.length ? <ul className="space-y-4">{goals.map((g) => (
              <li key={g.type} className="flex gap-3">{g.status === 'revoked' ? <CircleX className="size-5 shrink-0 text-bad" aria-hidden /> : g.issued ? <CircleCheck className="size-5 shrink-0 text-good" aria-hidden /> : <CircleDashed className="size-5 shrink-0 text-muted" aria-hidden />}
                <div><p className="font-semibold">{CERT_TYPE[g.type]}</p>{g.issued ? <TextLink to="/student/certificates">{g.status === 'valid' ? 'Issued' : 'Revoked'}</TextLink> : <ul className="text-sm text-muted">{g.unmet.length ? g.unmet.map((u) => <li key={u}>{u}</li>) : <li>Requirements met. Our team will issue it.</li>}</ul>}</div></li>
            ))}</ul> : <p className="text-muted">Your enrollment does not include a certificate.</p>}</Card>
          </div>
        </div>
      </>
    );
  }}</Loaded>;
}
