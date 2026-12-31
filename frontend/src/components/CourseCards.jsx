import { ArrowRight, BookOpen } from 'lucide-react';
import { IconTile, Tile } from '@/components/site';
import { Badge, Button, ErrorState, Skeleton, TextLink } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { CERT_TYPE, LEVEL } from '@/lib/labels';

export default function CourseCards({ limit }) {
  const { data, error, reload } = useApi('/courses');
  if (error) return <Tile><ErrorState error={error} retry={reload} /></Tile>;
  if (!data) return <div role="status" aria-label="Loading courses" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="site-waiting h-56" />)}</div>;
  if (!data.length) {
    return (
      <Tile className="site-none">
        <IconTile icon={BookOpen} />
        <div className="flex-1"><p className="font-serif text-2xl">No courses are open right now</p><p className="mt-1 text-muted">Tell us what you want to learn and we will let you know when it opens.</p></div>
        <Button to="/contact" variant="secondary">Send an enquiry</Button>
      </Tile>
    );
  }
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {data.slice(0, limit).map((c) => (
        <Tile as="li" key={c._id} className="site-card">
          <p className="text-sm text-muted">{LEVEL[c.level]}{c.durationHours > 0 && `, ${c.durationHours} hours`}</p>
          <h3 className="mt-2 font-serif break-words"><TextLink to={`/courses/${c.slug}`}>{c.title}<ArrowRight aria-hidden /></TextLink></h3>
          <p className="mt-2 flex-1 text-muted">{c.summary}</p>
          <p className="mt-6 flex flex-wrap gap-1.5">{c.certificateTypes.map((t) => <Badge key={t} tone="info">{CERT_TYPE[t]}</Badge>)}</p>
        </Tile>
      ))}
    </ul>
  );
}
