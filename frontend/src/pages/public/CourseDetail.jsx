import { useParams } from 'react-router-dom';
import LeadForm from '@/components/LeadForm';
import { Card, Loaded, TextLink } from '@/components/ui';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, LEVEL } from '@/lib/labels';

export default function CourseDetail() {
  const { slug } = useParams();
  const query = useApi(`/courses/${encodeURIComponent(slug)}`);
  useTitle(query.data?.title);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <TextLink to="/courses" className="text-sm">← All courses</TextLink>
      <div className="mt-3"><Loaded query={query}>{(c) => {
        const { attendance, completion } = c.eligibility;
        const how = {
          attendance: `Attend at least ${attendance.thresholdPercent}% of the ${attendance.totalSessions} sessions.`,
          completion: `Complete ${completion.requiredProgressPercent}% of the course material${completion.minAttendancePercent ? ` and attend ${completion.minAttendancePercent}% of sessions` : ''}.`,
          expert: 'Complete the course and pass the expert examination.',
        };
        return (
          <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
            <div className="space-y-8">
              <header><h1 className="font-serif text-4xl font-semibold">{c.title}</h1><p className="mt-2 text-muted">{LEVEL[c.level]}{c.durationHours > 0 && `, ${c.durationHours} hours`}</p></header>
              <p className="max-w-prose text-lg whitespace-pre-line">{c.description || c.summary}</p>
              {c.materials.length > 0 && <section><h2 className="mb-3 text-xl font-semibold">What you will cover</h2><ol className="list-decimal space-y-1.5 pl-5">{c.materials.map((m, i) => <li key={`${i}-${m.title}`}>{m.title}</li>)}</ol></section>}
              {c.certificateTypes.length > 0 && <section><h2 className="mb-3 text-xl font-semibold">Certificates you can earn</h2><dl className="space-y-3">{c.certificateTypes.map((t) => <div key={t}><dt className="font-semibold">{CERT_TYPE[t]}</dt><dd className="text-muted">{how[t]}</dd></div>)}</dl></section>}
            </div>
            <Card title="Ask about this course" className="self-start"><LeadForm key={c._id} source="Course page" enquiryType="course" courseId={c._id} /></Card>
          </div>
        );
      }}</Loaded></div>
    </div>
  );
}
