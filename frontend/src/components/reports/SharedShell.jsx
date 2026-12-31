/* featureos:scheduled-reports-module@1.0.8 */
import { useEffect } from 'react';
import { useSite } from '@/context/SiteContext';
import { PAPER } from './parts';

/** The frame of the pages opened from an email: no menu, no sign-in, not indexed, and the same light look for everyone. */
export default function SharedShell({ product, chip, actions, children, narrow }) {
  const { site } = useSite();
  useEffect(() => {
    const tag = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex, nofollow' });
    document.head.append(tag);
    return () => tag.remove();
  }, []);
  return (
    <div style={PAPER} className="min-h-dvh bg-bg text-text">
      <header className="border-b border-line bg-surface">
        <div className={`mx-auto flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 ${narrow ? 'max-w-2xl' : 'max-w-6xl'}`}>
          <span className="font-semibold">{product || site.organizationName}</span><span className="rounded bg-sunken px-2 py-0.5 text-sm text-muted">{chip}</span>
          {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
        </div>
      </header>
      <main id="main" className={`mx-auto px-4 py-8 sm:px-6 ${narrow ? 'max-w-2xl' : 'max-w-6xl'}`}>{children}</main>
    </div>
  );
}
