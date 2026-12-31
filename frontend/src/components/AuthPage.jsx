import PageBanner from '@/components/site/PageBanner';
import { Card } from '@/components/ui';
import { useTitle } from '@/lib/hooks';

/** wide: a page with the picture banner, and aside beside the form. Otherwise the text and form that PublicLayout puts beside the picture. */
export default function AuthPage({ eyebrow = 'Your account', title, text, children, footer, wide, aside }) {
  useTitle(title);
  if (wide) return <><PageBanner eyebrow={eyebrow} title={title} text={text} /><div className="site-width site-body site-beside"><div className="min-w-0"><Card>{children}</Card>{footer && <p className="mt-6 text-muted">{footer}</p>}</div>{aside}</div></>;
  return <div className="site-auth-form"><p className="site-eyebrow">{eyebrow}</p><h1 className="site-display">{title}</h1>{text && <p className="mt-3 text-muted">{text}</p>}<div className="mt-8">{children}</div>{footer && <p className="site-auth-more">{footer}</p>}</div>;
}
export const Sent = ({ title, text }) => <div role="status" className="site-sent"><p className="font-semibold">{title}</p><p className="mt-1 text-text">{text}</p></div>;
