// featureos:table-standard-format1@1.8.2
import DataTable from '@/components/table/DataTable';
import SourceExport from '@/components/table/SourceExport';
import { Badge, Button, Card, Empty, Loaded, PageHeader, Progress, Stat, StatStrip, TextLink, Two } from '@/components/ui';
import { date, dateTime } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, STATUS } from '@/lib/labels';

export default function Dashboard() {
  const query = useApi('/students/dashboard');
  useTitle('Dashboard');
  return <Loaded query={query}>{(d) => (
    <>
      <PageHeader title={`Welcome, ${d.profile.name}`}><SourceExport source="dashboard-student" name="Dashboard" /></PageHeader>
      <StatStrip>
        <Stat label="Enrolled courses" value={d.courses.length} to="/student/courses" /><Stat label="Completed courses" value={d.courses.filter((c) => c.status === 'completed').length} to="/student/courses" />
        <Stat label="Pending exams" value={d.pendingExams.length} to="/student/exams" /><Stat label="Certificates earned" value={d.certificates.filter((c) => c.status === 'valid').length} to="/student/certificates" />
      </StatStrip>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Continue learning" action={<TextLink to="/student/courses">All courses</TextLink>}>
          {d.courses.length ? <ul className="space-y-5">{d.courses.slice(0, 4).map((e) => <li key={e._id}><TextLink to={`/student/courses/${e._id}`}>{e.course.title}</TextLink><div className="mt-1"><Progress value={e.progressPercent} label="Progress" /></div></li>)}</ul> : <Empty title="No courses yet" text="Courses appear here when your institution or our team enrolls you."><Button to="/courses" variant="secondary">Browse courses</Button></Empty>}
        </Card>
        <Card title="Pending exams" action={<TextLink to="/student/exams">All exams</TextLink>}>
          {d.pendingExams.length ? <ul className="divide-y divide-line">{d.pendingExams.map((e) => <li key={e._id} className="flex items-center justify-between gap-3 py-3 first:pt-0"><Two a={e.title} b={`${e.course.title}, ${e.durationMinutes} minutes`} /><Button size="sm" variant="secondary" to="/student/exams">View</Button></li>)}</ul> : <Empty title="No exams waiting" />}
        </Card>
        <DataTable title="Recent results" name="Recent results" paramPrefix="res" defaultLimit={10} titleAction={<TextLink to="/student/results">All results</TextLink>} source="student-results" url="/students/results" empty={{ title: 'No results yet' }} rowName={(r) => `${r.exam?.title}, attempt ${r.attemptNumber}`} columns={[
          { key: 'exam', label: 'Exam', locked: true, fill: true, value: (r) => r.exam?.title, cell: (r) => <Two a={r.exam?.title} b={date(r.submittedAt)} /> }, { key: 'submittedAt', label: 'Finished', type: 'datetime', hidden: true }, { key: 'percentage', label: 'Score', type: 'percent' }, { key: 'passed', label: 'Result', type: 'boolean', status: STATUS.result },
        ]} />
        <Card title="Certificates" action={<TextLink to="/student/certificates">All certificates</TextLink>}>
          {d.certificates.length ? <ul className="divide-y divide-line">{d.certificates.slice(0, 5).map((c) => <li key={c._id} className="flex items-center justify-between gap-3 py-3 first:pt-0"><Two a={c.courseName} b={c.certificateId} /><Badge>{CERT_TYPE[c.type]}</Badge></li>)}</ul> : <Empty title="No certificates yet" text="They appear here as soon as you meet a course's requirements." />}
        </Card>
        <Card title="Recent activity" className="lg:col-span-2">{d.activity.length ? <ul className="space-y-2.5">{d.activity.map((a) => <li key={a._id} className="flex flex-wrap justify-between gap-x-4"><span>{a.subject}</span><span className="text-sm text-muted">{dateTime(a.createdAt)}</span></li>)}</ul> : <Empty title="Nothing yet" />}</Card>
      </div>
    </>
  )}</Loaded>;
}
