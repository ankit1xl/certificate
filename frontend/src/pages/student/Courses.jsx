import { Badge, Button, Card, Empty, Loaded, PageHeader, Progress, Status } from '@/components/ui';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

export default function Courses() {
  const query = useApi('/students/courses');
  useTitle('My courses');
  return (
    <><PageHeader title="My courses" />
      <Loaded query={query}>{(list) => (list.length ? (
        <ul className="grid gap-5 md:grid-cols-2">{list.map((e) => (
          <li key={e._id} className="flex flex-col rounded-lg border border-line bg-surface p-5">
            <div className="flex items-start justify-between gap-3"><h2 className="text-lg font-semibold">{e.course.title}</h2><Status of={STATUS.enrollment} value={e.status} /></div>
            <p className="mt-1 flex-1 text-muted">{e.course.summary}</p>
            <div className="my-4"><Progress value={e.progressPercent} label="Progress" /></div>
            <div className="flex flex-wrap items-center justify-between gap-3"><span className="flex flex-wrap gap-1.5">{e.entitlements.filter((x) => x.status === 'active').map((x) => <Badge key={x.certificateType}>{CERT_TYPE[x.certificateType]}</Badge>)}</span><Button size="sm" to={`/student/courses/${e._id}`}>Open course</Button></div>
          </li>
        ))}</ul>
      ) : <Card><Empty title="No courses yet" text="Courses appear here when your institution or our team enrolls you."><Button to="/courses" variant="secondary">Browse courses</Button></Empty></Card>)}</Loaded></>
  );
}
