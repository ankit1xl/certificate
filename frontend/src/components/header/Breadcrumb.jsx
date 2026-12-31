// featureos:global-header@1.0.0
import { ChevronRight } from 'lucide-react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import { useRecordName } from './crumbs';

const SHARED = [{ to: '/search', label: 'Search results' }, { to: '/notifications', label: 'Notifications' }];
/** Area › Page › Record, worked out from the address and the menu. */
export default function Breadcrumb({ area, nav }) {
  const { pathname } = useLocation();
  const record = useRecordName();
  const page = [...nav, ...SHARED].find((n) => matchPath({ path: n.to, end: false }, pathname));
  const deep = page && !matchPath(page.to, pathname) && record;
  const current = deep || page?.label || record;
  return (
    <nav aria-label="You are here" className="look-crumbs flex min-w-0 items-center gap-1.5 whitespace-nowrap text-muted">
      <span className="max-sm:hidden">{area}</span><ChevronRight className="size-3.5 shrink-0 opacity-70 max-sm:hidden" aria-hidden />
      {deep && <><Link to={page.to} className="look-crumb-page rounded hover:text-text hover:underline max-sm:hidden">{page.label}</Link><ChevronRight className="size-3.5 shrink-0 opacity-70 max-sm:hidden" aria-hidden /></>}
      {current && <b aria-current="page" title={current} className={`min-w-0 truncate font-semibold text-text ${deep ? 'sm:max-w-[22ch] lg:max-w-[40ch]' : ''}`}>{current}</b>}
    </nav>
  );
}
