import { CircleCheck, CircleDashed, CircleX } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Button, Card, Checkbox, Empty, Loaded, PageHeader, Progress, Status, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

export default function CourseView() {
  const { id } = useParams();
  const query = useApi(`/students/courses/${id}`);
  const { run, busy } = useAction();
  const [choice, setChoice] = useState(null); // shown at once, dropped if saving fails
  useTitle(query.data?.enrollment.course.title);
  return <Loaded query={query}>{({ enrollment: e, goals }) => {
    const c = e.course;
    const toggle = async (m, done) => { setChoice({ id: m._id, done }); if ((await run(() => api.put(`/students/courses/${id}/materials/${m._id}`, { done }), { name: m._id })).ok) query.reload(); else setChoice(null); };
    return (
      <>
        <PageHeader title={c.title} text={c.summary} back={{ to: '/student/courses', label: 'My courses' }}><Status of={STATUS.enrollment} value={e.status} /></PageHeader>
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <Card title="Course material">
            {c.materials.length ? <ol className="divide-y divide-line">{c.materials.map((m, i) => {
              const done = choice?.id === m._id ? choice.done : e.completedMaterials.includes(m._id);
              return (
                <li key={m._id} className="py-4 first:pt-0">
                  <h3 className="font-semibold">{i + 1}. {m.title}</h3>
                  {m.type === 'text' ? <div className="mt-2 max-w-prose whitespace-pre-line">{m.body}</div> : <Button size="sm" variant="secondary" href={m.url} className="mt-2">{m.type === 'video' ? 'Watch video' : 'Open material'}</Button>}
                  <Checkbox label="Mark as done" checked={done} disabled={Boolean(busy)} onChange={(ev) => toggle(m, ev.target.checked)} />
                </li>
              );
            })}</ol> : <Empty title="No material has been added" text="This course may run through live sessions." />}
          </Card>
          <div className="space-y-6">
            <Card title="Your progress"><div className="space-y-4"><Progress value={e.progressPercent} label="Material" />{c.eligibility.attendance.totalSessions > 0 && <Progress value={e.attendancePercent} label={`Attendance (${e.sessionsAttended} of ${c.eligibility.attendance.totalSessions})`} />}</div></Card>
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
