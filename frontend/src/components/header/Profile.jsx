// featureos:global-header@1.0.0
import { Building2, ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { initials } from './logic';
import Popover, { ripple } from './Popover';

const ROLES = { super_admin: 'Super admin', admin: 'Staff', partner: 'Partner', student: 'Student' };
export const roleName = (role) => ROLES[role] ?? 'Member';
const ACCOUNT = { partner: '/partner/profile', student: '/student/profile' };
export const accountPath = (role) => ACCOUNT[role] ?? '/admin/settings?tab=security';

const Avatar = ({ me, large }) => <span className={`gh-avatar ${large ? 'large' : ''}`}>{me.avatarUrl ? <img src={me.avatarUrl} alt="" className="size-full object-cover" /> : initials(me.name) || <UserRound className="size-1/2" />}</span>;

function Menu({ me, anchor, onClose, onSignOut }) {
  const list = useRef(null);
  useEffect(() => { list.current.querySelector('[role=menuitem]').focus({ preventScroll: true }); }, []);
  const keys = (e) => {
    const all = [...list.current.querySelectorAll('[role=menuitem]')];
    const at = all.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
    if (to !== undefined) { e.preventDefault(); all.at(to % all.length).focus(); }
    if (e.key === 'Tab') { e.preventDefault(); onClose(true); }
  };
  const item = 'flex min-h-10 w-full items-center gap-(--gap-s) rounded-lg px-3 py-2 text-left focus-visible:-outline-offset-2 pointer-coarse:min-h-11';
  return (
    <Popover id="profile-menu" anchor={anchor} label="Your profile" width={320} onClose={onClose}>
      <div className="gh-steps flex items-center gap-2.5 border-b border-line px-(--pad-panel) py-(--gap-m)" style={{ background: 'radial-gradient(120% 140% at 100% 0%, var(--acc-soft) 0%, transparent 70%)' }}>
        <span aria-hidden><Avatar me={me} large /></span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{me.name || 'Signed in'}</p>
          {me.email && <p className="truncate text-sm text-muted">{me.email}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><span className="rounded-full border border-primary-line bg-primary-soft px-2 font-mono text-[10px] tracking-wider text-primary uppercase">{roleName(me.role)}</span>{me.company?.name && <span className="flex min-w-0 items-center gap-1 text-sm text-muted"><Building2 className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{me.company.name}</span></span>}</p>
        </div>
      </div>
      <div ref={list} role="menu" aria-label="Your profile" onKeyDown={keys} className="gh-steps p-1.5">
        <Link role="menuitem" tabIndex={-1} to={accountPath(me.role)} onClick={() => onClose(true)} className={`${item} text-muted hover:bg-sunken hover:text-text`}><UserRound className="size-4" aria-hidden />My account</Link>
        <hr className="my-1.5 border-line" />
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => { onClose(true); onSignOut(); }} className={`${item} text-bad hover:bg-bad-soft`}><LogOut className="size-4" aria-hidden />Sign out</button>
      </div>
    </Popover>
  );
}

export function ProfileButton({ me: fetched, open, onToggle, onClose, onSignOut }) {
  const { user } = useAuth();
  const me = { ...user, ...fetched };
  const button = useRef(null);
  const close = (back) => { onClose(); if (back) button.current?.focus(); };
  return (
    <>
      <button ref={button} type="button" aria-label="Your profile" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? 'profile-menu' : undefined} onPointerDown={ripple} onClick={() => (open ? close(true) : onToggle())} className="gh-me">
        <span className="gh-ring" aria-hidden><Avatar me={me} /><span className="gh-online" /></span>
        <span className="flex min-w-0 flex-col leading-tight max-md:hidden">
          <b className="max-w-[16ch] truncate text-sm leading-tight font-semibold">{me.name || 'Signed in'}</b>
          <span className="flex max-w-[18ch] items-center gap-1 text-xs text-muted">{me.company?.name ? <><Building2 className="size-3 shrink-0" aria-hidden /><span className="truncate">{me.company.name}</span></> : roleName(me.role)}</span>
        </span>
        <span className="gh-chev max-md:hidden"><ChevronDown aria-hidden /></span>
      </button>
      {open && <Menu me={me} anchor={button} onClose={close} onSignOut={onSignOut} />}
    </>
  );
}
