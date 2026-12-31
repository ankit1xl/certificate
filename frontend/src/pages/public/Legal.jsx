import { useLocation } from 'react-router-dom';
import { LEGAL } from '@/components/site/legal';
import PageBanner from '@/components/site/PageBanner';
import { ErrorState, Skeleton } from '@/components/ui';
import { useSite } from '@/context/SiteContext';
import { date } from '@/lib/format';
import { useApi, useTitle } from '@/lib/hooks';
import { legalBlocks } from '@/lib/legalText';
import NotFound from './NotFound';

/** Privacy, terms and refunds. The text comes from Settings; while a page is switched off its address does not exist. */
export default function Legal() {
  const path = useLocation().pathname.replace(/\/+$/, '');
  const [name, title, description] = LEGAL[path];
  const { site } = useSite();
  const listed = site.legal?.includes(path); // unknown until the settings are there
  const { data, error, reload } = useApi(listed ? `/legal${path}` : null);
  const missing = listed === false || error?.status === 404;
  useTitle(missing ? 'Page not found' : site.organizationName ? `${title} | ${site.organizationName}` : title, missing ? undefined : description);
  if (missing) return <NotFound />;
  return (
    <>
      <PageBanner slim eyebrow={name} title={title} text={data && <>Last changed on {date(data.updatedAt)}</>} />
      <div className="site-width site-body">
        {error && <ErrorState error={error} retry={reload} />}
        {!data && !error && <div role="status" aria-label="Loading" className="site-narrow space-y-4"><Skeleton className="h-6" /><Skeleton className="h-40" /></div>}
        {data && <div className="site-legal">{legalBlocks(data.text).map((b, i) => (b.type === 'title' ? <h2 key={i}>{b.text}</h2> : b.type === 'list' ? <ul key={i}>{b.items.map((t) => <li key={t}>{t}</li>)}</ul> : <p key={i}>{b.text}</p>))}</div>}
      </div>
    </>
  );
}
