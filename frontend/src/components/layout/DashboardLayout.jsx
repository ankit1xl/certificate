// featureos:global-header@1.0.0
// featureos:draggable-sidebar@1.1.1
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from '@/components/header/Header';
import Palette from '@/components/header/Palette';
import { ShellProvider, useUnread } from '@/components/header/Shell';
import Sidebar from '@/components/header/Sidebar';
import SignOutDialog from '@/components/header/SignOut';
import { readStored, store } from '@/components/header/storage';
import { Skeleton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/lib/hooks';

const RAIL = 'cert.sidebarCollapsed';
const isWide = () => matchMedia('(min-width: 1024px)').matches;

/** The frame of every signed-in page. nav: [{ id, to, label, icon, permission?, section?, group? }], section being the id and group the name of its part of the menu; look: its styles in src/look. */
export default function DashboardLayout({ nav, home, area, look = null }) {
  const { can } = useAuth();
  const { pathname } = useLocation();
  const [rail, setRail] = useState(() => readStored(RAIL, false) === true);
  const [drawerAt, setDrawerAt] = useState(null);
  const [dialog, setDialog] = useState(null); // 'palette' | 'signOut'
  const [panel, setPanel] = useState(null); // the one open header panel
  const unread = useUnread();
  const { data: me } = useApi('/me');
  const searchOn = me?.searchEnabled !== false; // the server can turn search off; missing means on
  const drawer = drawerAt === pathname; // navigating closes the drawer
  const allowed = useMemo(() => nav.filter((n) => !n.permission || can(n.permission)), [nav, can]);
  const pages = useMemo(() => allowed.map((n) => ({ ...n, area })), [allowed, area]);

  const toggleRail = useCallback(() => { store(RAIL, !rail); setRail(!rail); }, [rail]);
  const toggleSidebar = useCallback(() => { if (isWide()) toggleRail(); else setDrawerAt((at) => (at === pathname ? null : pathname)); }, [toggleRail, pathname]);
  const openPalette = useCallback(() => { setPanel(null); setDialog('palette'); }, []);
  const askSignOut = useCallback(() => { setPanel(null); setDialog('signOut'); }, []);
  const closeDialog = useCallback((name) => setDialog((d) => (d === name ? null : d)), []);

  useLayoutEffect(() => {
    window.certDisplay.setLook(look);
    return () => window.certDisplay.setLook(null);
  }, [look]);
  useEffect(() => { // a window made wider must not come back to an open drawer
    const wide = matchMedia('(min-width: 1024px)');
    const close = () => setDrawerAt(null);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);
  useEffect(() => {
    const keys = (e) => {
      const combo = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';
      const typing = e.target.closest?.('input, textarea, select, [contenteditable=true]');
      const slash = e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (!searchOn || (!combo && !slash)) return;
      const other = document.querySelector('dialog[open]');
      if (combo) e.preventDefault(); // the browser would open its own search
      if (other?.id === 'palette') { if (combo) closeDialog('palette'); return; }
      if (other) return; // finish the open form first
      e.preventDefault();
      openPalette();
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [openPalette, closeDialog, searchOn]);

  const shell = useMemo(() => ({ me, searchOn, unread, panel, setPanel, openPalette, askSignOut, paletteOpen: dialog === 'palette' }), [me, searchOn, unread, panel, openPalette, askSignOut, dialog]);
  return (
    <ShellProvider value={shell}>
      <div className="flex min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-60 focus:bg-surface focus:p-3">Skip to content</a>
        <Sidebar catalogue={nav} nav={allowed} home={home} area={area} rail={rail} open={drawer} onClose={() => setDrawerAt(null)} />
        <div className="flex min-w-0 flex-1 flex-col" inert={drawer}>
          <Header area={area} nav={allowed} rail={rail} drawer={drawer} onToggleRail={toggleRail} onOpenDrawer={() => setDrawerAt(pathname)} />
          <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"><div className="look-content mx-auto max-w-6xl"><Suspense fallback={<Skeleton className="h-64" />}><Outlet /></Suspense></div></main>
        </div>
        {dialog === 'palette' && <Palette pages={pages} onClose={() => closeDialog('palette')} onSignOut={askSignOut} onToggleSidebar={toggleSidebar} />}
        {dialog === 'signOut' && <SignOutDialog onClose={() => closeDialog('signOut')} />}
      </div>
    </ShellProvider>
  );
}
