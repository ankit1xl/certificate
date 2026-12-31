// featureos:global-header@1.0.0
import { Award } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSite } from '@/context/SiteContext';

/** sub: a second line under the name, shown by the ocean look only. compact: only the mark shows from 1024px, for the collapsed sidebar. */
export default function Brand({ to = '/', compact, sub }) {
  const { site } = useSite();
  const text = 'look-brand font-serif text-lg leading-tight font-semibold';
  if (site.hasLogo) {
    const scale = (site.logoScale ?? 100) / 100;
    const height = `min(${2.25 * scale}rem, var(--header-h) - 10px)`;
    // The row is as high as the logo. Beside a wide logo a name without room for a few letters wraps out of sight.
    return (
      <Link to={to} className={`flex min-w-0 flex-wrap items-center gap-x-2.5 overflow-hidden rounded ${text}`} style={{ height }}>
        <img src={`/api/logo?v=${site.logoVersion}`} alt="" className={`h-full max-w-(--logo-w) shrink-0 object-contain ${compact ? 'lg:max-w-11' : ''}`} style={{ '--logo-w': `${7 * scale}rem` }} />
        <span className={`flex h-full min-w-0 flex-[1_1_5rem] items-center ${compact ? 'lg:sr-only' : ''}`}><span className="truncate">{site.organizationName}</span></span>
      </Link>
    );
  }
  return (
    <Link to={to} className={`flex min-w-0 items-center gap-2.5 rounded ${text}`}>
      <span className="look-brand-mark grid size-9 shrink-0 place-items-center rounded-md bg-primary text-on-primary"><Award className="size-5" aria-hidden /></span>
      <span className={`truncate ${compact ? 'lg:sr-only' : ''}`}>{site.organizationName}{sub && <span aria-hidden className="look-brand-sub">{sub}</span>}</span>
    </Link>
  );
}
