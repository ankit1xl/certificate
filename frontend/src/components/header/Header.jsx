// featureos:global-header@1.0.0
import './header.css';
import { Bell, LogOut, Menu, PanelLeft, Search } from 'lucide-react';
import { useRef, useState } from 'react';
import Breadcrumb from './Breadcrumb';
import { DisplayButton } from './Display';
import { badgeText } from './logic';
import { NotificationsPanel } from './Notifications';
import { ripple } from './Popover';
import { ProfileButton } from './Profile';
import { useShell } from './Shell';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const square = 'size-(--header-ctl) shrink-0 place-items-center rounded-[9px] border border-line text-muted transition-colors hover:border-primary-line hover:text-primary';

function Badge({ count }) {
  const [first] = useState(count);
  return <span key={count} aria-hidden className={`gh-badge ${count === first ? '' : 'bump'}`}>{badgeText(count)}</span>;
}
function BellButton({ open, onToggle, onClose }) {
  const { unread } = useShell();
  const button = useRef(null);
  const close = (back) => { onClose(); if (back) button.current?.focus(); };
  const count = unread.count ?? 0;
  return (
    <>
      <button ref={button} type="button" aria-label={count ? `Notifications, ${count} unread` : 'Notifications'} data-tip="Notifications" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'notifications-panel' : undefined} onPointerDown={ripple} onClick={() => (open ? close(true) : onToggle())} className={`gh-btn gh-bell ${count ? 'unread' : ''}`}><Bell aria-hidden />{count > 0 && <Badge count={count} />}</button>
      {open && <NotificationsPanel anchor={button} onClose={close} />}
    </>
  );
}

export default function Header({ area, nav, rail, drawer, onToggleRail, onOpenDrawer }) {
  const { me, searchOn, openPalette, paletteOpen, askSignOut, panel, setPanel } = useShell();
  const control = (name) => ({ open: panel === name, onToggle: () => setPanel(name), onClose: () => setPanel((p) => (p === name ? null : p)) });
  return (
    <header className="gh-bar sticky top-0 z-30 flex items-center gap-(--gap-m) border-b border-line px-(--gap-l) py-(--header-y) max-md:gap-2 max-md:px-4">
      <button type="button" aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} title={rail ? 'Expand sidebar' : 'Collapse sidebar'} aria-pressed={rail} onClick={onToggleRail} className={`hidden lg:grid ${square}`}><PanelLeft className={`size-4 transition-transform duration-250 ${rail ? 'rotate-180' : ''}`} aria-hidden /></button>
      <button type="button" aria-label="Open menu" aria-expanded={drawer} onClick={onOpenDrawer} className={`grid lg:hidden ${square}`}><Menu className="size-4.5" aria-hidden /></button>
      <Breadcrumb area={area} nav={nav} />
      {searchOn && <button type="button" aria-label="Search everything" aria-haspopup="dialog" aria-expanded={paletteOpen} aria-controls={paletteOpen ? 'palette' : undefined} aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} onClick={openPalette}
        className="flex size-[38px] shrink-0 items-center justify-center gap-2 rounded-full bg-sunken text-muted shadow-[inset_0_0_0_1px_var(--line)] transition-colors hover:bg-surface hover:text-text min-[1101px]:w-[260px] min-[1101px]:min-w-[140px] min-[1101px]:shrink-100 min-[1101px]:justify-start min-[1101px]:pr-1.5 min-[1101px]:pl-3.5 pointer-coarse:h-11 max-[1100px]:pointer-coarse:w-11">
        <Search className="size-4 shrink-0" aria-hidden /><span className="flex-1 truncate text-left text-sm max-[1100px]:hidden">Search everything…</span><span className="flex gap-0.5 max-[1100px]:hidden"><kbd className="gh-kbd">{isMac ? '⌘' : 'Ctrl'}</kbd><kbd className="gh-kbd">K</kbd></span>
      </button>}
      <div className="ml-auto flex shrink-0 items-center gap-2.5 max-md:gap-1.5">
        <div className="gh-pill flex items-center gap-0.5 rounded-full border border-line bg-surface p-1 shadow-pill max-md:p-[3px]">
          <BellButton {...control('notifications')} />
          <DisplayButton {...control('display')} />
          <span aria-hidden className="mx-1 h-[22px] w-px bg-linear-to-b from-transparent via-field to-transparent max-md:mx-0.5" />
          <ProfileButton me={me} {...control('profile')} onSignOut={askSignOut} />
        </div>
        <button type="button" aria-label="Sign out" data-tip="Sign out" aria-haspopup="dialog" onPointerDown={ripple} onClick={askSignOut} className="gh-out"><LogOut aria-hidden /></button>
      </div>
    </header>
  );
}
