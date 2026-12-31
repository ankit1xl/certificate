// featureos:global-header@1.0.0
import { Award } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSite } from '@/context/SiteContext';

/** compact: only the mark shows from 1024px, for the collapsed sidebar. */
export default function Brand({ to = '/', compact }) {
  const { site } = useSite();
  return (
    <Link to={to} className="flex min-w-0 items-center gap-2.5 rounded font-serif text-lg leading-tight font-semibold">
      {site.hasLogo ? <img src="/api/logo" alt="" className={`h-9 object-contain ${compact ? 'max-w-28 lg:max-w-11' : 'max-w-28'}`} /> : <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-on-primary"><Award className="size-5" aria-hidden /></span>}
      <span className={`truncate ${compact ? 'lg:sr-only' : ''}`}>{site.organizationName}</span>
    </Link>
  );
}
