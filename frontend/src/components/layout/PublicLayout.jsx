// featureos:global-header@1.0.0
import { Menu } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { Wave } from '@/components/site';
import { legalLinks } from '@/components/site/legal';
import SplitPage from '@/components/site/SplitPage';
import ThemeButton from '@/components/site/ThemeButton';
import { Button, IconButton } from '@/components/ui';
import { homeFor, useAuth } from '@/context/AuthContext';
import { useSite } from '@/context/SiteContext';
import { usePreview } from '@/lib/preview';
import Brand from './Brand';
import { FOOTER } from './siteLinks';
import { Drawer, MegaMenu } from './SiteMenu';

const LINKS = [['/courses', 'Courses'], ['/verify', 'Verify a certificate'], ['/partners', 'For partners'], ['/help', 'Help']];
/** Summaries of the pages outside pages.js. Information pages and courses bring their own. */
const ABOUT = {
  '/courses': 'All open courses with level, duration and the certificates each one leads to.', '/verify': 'Enter a certificate ID or scan its QR code to see whether the certificate is valid, revoked or not found.',
  '/contact': 'Send a question to our team, request a demo or ask for a callback.', '/partners/register': 'Register a college, training centre or company as a partner and enroll students from a spreadsheet after approval.',
};
/** Pages with the form beside a picture instead of the usual header and footer. */
const SPLIT = { '/login': 'return', '/forgot-password': 'return', '/reset-password': 'return', '/register': 'join' };

const SkipLink = () => <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-60 focus:bg-surface focus:p-3">Skip to content</a>;

function Footer({ user }) {
  const { site } = useSite();
  const account = user ? [[homeFor(user), 'My dashboard']] : [['/login', 'Sign in'], ...(site.allowStudentRegistration ? [['/register', 'Create account']] : [])];
  return (
    <footer className="site-footer">
      <Wave shape={2} tone="deep" />
      <div><div className="site-width">
        <div className="site-footer-top">
          <p className="site-display site-footer-name">{site.organizationName}</p>
          {(site.supportEmail || site.supportPhone) && <p>{site.supportEmail && <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>}{site.supportPhone && <a href={`tel:${site.supportPhone}`}>{site.supportPhone}</a>}</p>}
        </div>
        <nav aria-label="Footer" className="site-footer-groups">{FOOTER.map(([title, links]) => <div key={title}><h2>{title}</h2><ul>{links.map((l) => <li key={l.path}><Link to={l.path}>{l.name}</Link></li>)}</ul></div>)}</nav>
        <div className="site-footer-end">
          <p>© {new Date().getFullYear()} {site.organizationName}</p>
          <ul>{[...account, ...legalLinks(site)].map(([to, label]) => <li key={to}><Link to={to}>{label}</Link></li>)}</ul>
        </div>
      </div></div>
    </footer>
  );
}

/** A new page starts at its top. Going back returns to where the visitor was, and a # address is handled by the page. */
function useScrollTop() {
  const { pathname, hash } = useLocation();
  const kind = useNavigationType();
  useEffect(() => { if (kind !== 'POP' && !hash) window.scrollTo(0, 0); }, [pathname, hash, kind]);
}

export default function PublicLayout() {
  const { user } = useAuth();
  const { site } = useSite();
  const { pathname, key } = useLocation();
  const [openAt, setOpenAt] = useState(null);
  const open = openAt === key; // navigating closes the menu
  const closeMenu = useCallback(() => setOpenAt(null), []);
  useScrollTop();
  usePreview({ pathname, name: site.organizationName, description: ABOUT[pathname.replace(/\/+$/, '')] ?? 'Learn online, meet the requirements and earn a certificate with its own ID and QR code that anyone can check.' });
  useLayoutEffect(() => {
    window.certDisplay.setLook('paper');
    return () => { if (document.documentElement.dataset.look === 'paper') window.certDisplay.setLook(null); };
  }, []);
  const split = SPLIT[pathname.replace(/\/+$/, '')];
  if (split) return <><SkipLink /><SplitPage side={split} links={[...LINKS, ...legalLinks(site)]} display={<ThemeButton />} /></>;

  const join = !user && site.allowStudentRegistration;
  const account = user ? <Button to={homeFor(user)}>My dashboard</Button> : <Button to="/login" variant={join ? 'secondary' : 'primary'}>Sign in</Button>;
  const register = join && <Button to="/register">Create account</Button>;
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="site-header">
        <div className="site-header-row">
          <Brand />
          <MegaMenu />
          <div className="flex shrink-0 items-center justify-end gap-2">
            <ThemeButton />
            <span className="hidden sm:block">{account}</span>
            {register && <span className="hidden xl:block">{register}</span>}
            <IconButton className="lg:hidden" label="Open menu" aria-haspopup="dialog" icon={Menu} onClick={() => setOpenAt(key)} />
          </div>
        </div>
      </header>
      {open && <Drawer onClose={closeMenu}>{account}{register}</Drawer>}
      <main id="main" tabIndex={-1} className="flex-1 outline-none"><Outlet /></main>
      <Footer user={user} />
    </div>
  );
}
