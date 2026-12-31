import { Badge, Button, Empty, ErrorState, Skeleton, TextLink } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { CERT_TYPE, LEVEL } from '@/lib/labels';

export default function CourseCards({ limit }) {
  const { data, error, reload } = useApi('/courses');
  if (error) return <ErrorState error={error} retry={reload} />;
  if (!data) return <div role="status" aria-label="Loading courses" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-48" />)}</div>;
  if (!data.length) return <Empty title="No courses are open right now" text="Tell us what you want to learn and we will let you know when it opens."><Button to="/contact" variant="secondary">Send an enquiry</Button></Empty>;
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {data.slice(0, limit).map((c) => (
        <li key={c._id} className="flex flex-col rounded-lg border border-line bg-surface p-5">
          <p className="text-sm text-muted">{LEVEL[c.level]}{c.durationHours > 0 && `, ${c.durationHours} hours`}</p>
          <h3 className="mt-1 text-xl font-semibold"><TextLink to={`/courses/${c.slug}`}>{c.title}</TextLink></h3>
          <p className="mt-2 flex-1 text-muted">{c.summary}</p>
          <p className="mt-4 flex flex-wrap gap-1.5">{c.certificateTypes.map((t) => <Badge key={t}>{CERT_TYPE[t]}</Badge>)}</p>
        </li>
      ))}
    </ul>
  );
}
