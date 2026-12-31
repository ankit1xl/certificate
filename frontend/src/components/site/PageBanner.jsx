import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Accented, Scene, Wave } from '.';

/** The picture banner on top of every public page except the landing page and the sign-in family. slim: lower, and without the picture on phones, for pages where the content matters more. */
export default function PageBanner({ eyebrow, title, phrase, text, back, slim, children }) {
  return (
    <header className="site-banner" data-slim={slim || undefined}>
      <Scene name="banner" first />
      <div className="site-width">
        <div className="site-banner-text">
          {back ? <Link to={back.to} className="site-crumb">← {back.label}</Link> : <nav aria-label="Breadcrumb"><ol className="site-crumbs"><li><Link to="/" className="site-crumb">Home</Link></li><li aria-hidden><ChevronRight className="size-3.5" /></li><li aria-current="page">{eyebrow ?? title}</li></ol></nav>}
          <h1 className="site-display"><Accented text={title} phrase={phrase} /></h1>
          {text && <p className="site-banner-lead">{text}</p>}
          {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
        </div>
      </div>
      <Wave shape={1} className="site-banner-edge" />
    </header>
  );
}
