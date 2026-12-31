import { Award, BadgeCheck, CalendarCheck } from 'lucide-react';
import { useParams } from 'react-router-dom';
import LeadForm from '@/components/LeadForm';
import { IconTile } from '@/components/site';
import PageBanner from '@/components/site/PageBanner';
import { Card, Loaded } from '@/components/ui';
import { useApi, useTitle } from '@/lib/hooks';
import { CERT_TYPE, LEVEL } from '@/lib/labels';

const ICON = { attendance: CalendarCheck, completion: Award, expert: BadgeCheck };
export default function CourseDetail() {
  const { slug } = useParams();
  const query = useApi(`/courses/${encodeURIComponent(slug)}`);
  const course = query.data;
  useTitle(course?.title, course?.summary);
  return (
    <>
      <PageBanner back={{ to: '/courses', label: 'All courses' }} title={course?.title ?? 'Course'} text={course && `${LEVEL[course.level]}${course.durationHours > 0 ? `, ${course.durationHours} hours` : ''}`} />
      <div className="site-width site-body"><Loaded query={query}>{(c) => {
        const { attendance, completion } = c.eligibility;
        const how = {
          attendance: `Attend at least ${attendance.thresholdPercent}% of the ${attendance.totalSessions} sessions.`,
          completion: `Complete ${completion.requiredProgressPercent}% of the course material${completion.minAttendancePercent ? ` and attend ${completion.minAttendancePercent}% of sessions` : ''}.`,
          expert: 'Complete the course and pass the expert examination.',
        };
        return (
          <div className="site-beside">
            <div className="site-course">
              <p className="max-w-prose text-lg whitespace-pre-line">{c.description || c.summary}</p>
              {c.materials.length > 0 && <section><h2>What you will cover</h2><ol className="site-steps">{c.materials.map((m, i) => <li key={`${i}-${m.title}`}>{m.title}</li>)}</ol></section>}
              {c.certificateTypes.length > 0 && <section><h2>Certificates you can earn</h2><dl className="site-earn">{c.certificateTypes.map((t) => <div key={t}><dt><IconTile icon={ICON[t]} />{CERT_TYPE[t]}</dt><dd>{how[t]}</dd></div>)}</dl></section>}
            </div>
            <Card title="Ask about this course" className="site-stay"><LeadForm key={c._id} source="Course page" enquiryType="course" courseId={c._id} /></Card>
          </div>
        );
      }}</Loaded></div>
    </>
  );
}
