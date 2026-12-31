// featureos:global-header@1.0.0
import '@/components/header/header.css';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { DisplayButton } from '@/components/header/Display';
import { Button, IconButton, TextLink } from '@/components/ui';
import { homeFor, useAuth } from '@/context/AuthContext';
import { useSite } from '@/context/SiteContext';
import Brand from './Brand';

const LINKS = [['/courses', 'Courses'], ['/verify', 'Verify a certificate'], ['/partners/register', 'For partners'], ['/contact', 'Contact']];

export default function PublicLayout() {
  const { user } = useAuth();
  const { site } = useSite();
  const [display, setDisplay] = useState(false);
  const { pathname } = useLocation();
  const [openAt, setOpenAt] = useState(null);
  const open = openAt === pathname; // navigating closes the menu
  const links = LINKS.map(([to, label]) => <NavLink key={to} to={to} className={({ isActive }) => `flex min-h-11 items-center rounded px-3 font-semibold ${isActive ? 'text-primary' : 'text-muted hover:text-text'}`}>{label}</NavLink>);
  const account = user ? <Button to={homeFor(user)}>My dashboard</Button> : <Button to="/login">Sign in</Button>;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <nav aria-label="Main" className="hidden items-center lg:flex">{links}</nav>
          <div className="flex items-center gap-1">
            <DisplayButton open={display} onToggle={() => setDisplay(true)} onClose={() => setDisplay(false)} />
            <span className="hidden sm:block">{account}</span>
            <IconButton className="lg:hidden" label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} icon={open ? X : Menu} onClick={() => setOpenAt(open ? null : pathname)} />
          </div>
        </div>
        {open && <nav aria-label="Main" className="border-t border-line px-3 py-2 lg:hidden">{links}<div className="p-3 sm:hidden">{account}</div></nav>}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <p>© {new Date().getFullYear()} {site.organizationName}</p>
          <p className="flex flex-wrap gap-x-5 gap-y-2">{site.supportEmail && <a className="hover:underline" href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>}{site.supportPhone && <a className="hover:underline" href={`tel:${site.supportPhone}`}>{site.supportPhone}</a>}<TextLink to="/verify">Verify a certificate</TextLink></p>
        </div>
      </footer>
    </div>
  );
}
