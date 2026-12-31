// featureos:global-header@1.0.0
import { Award, Bell, Building2, CalendarClock, CircleAlert, CircleCheck, ClipboardCheck, CreditCard, FileSpreadsheet, ListChecks, Upload, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '@/lib/hooks';
import { timeAgo } from './logic';
import Popover, { linkClass, PanelFoot, PanelHead } from './Popover';
import { useShell } from './Shell';

const ICONS = [[/fail|reject|revoke|problem|error/, CircleAlert], [/certificate/, Award], [/payment|refund|order/, CreditCard], [/exam|attempt/, ClipboardCheck], [/result/, FileSpreadsheet], [/upload|import/, Upload], [/partner/, Building2], [/lead|enquir/, ListChecks], [/report/, CalendarClock], [/student|staff|member|enrol/, UserPlus]];
const iconFor = (kind = '') => ICONS.find(([re]) => re.test(kind))?.[1] ?? Bell;

export function NotificationRow({ item, onOpen }) {
  const { unread } = useShell();
  const read = unread.isRead(item);
  const Icon = iconFor(item.kind);
  return (
    <li>
      <Link to={item.href || '/notifications'} onClick={() => { unread.markRead(item); onOpen?.(); }} className="flex gap-2.5 rounded-lg p-2.5 hover:bg-sunken focus-visible:-outline-offset-2">
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${read ? 'bg-sunken text-muted' : 'bg-primary-soft text-primary'}`}><Icon className="size-4" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm leading-snug break-words ${read ? 'text-muted' : ''}`}>{item.parts.map((p, i) => (p.bold ? <b key={i} className="font-semibold">{p.text}</b> : <span key={i}>{p.text}</span>))}</span>
          <time dateTime={item.createdAt} className="text-sm text-muted">{timeAgo(item.createdAt)}</time>
        </span>
        <span className={`gh-dot ${read ? 'read' : ''}`}>{!read && <span className="sr-only">Unread</span>}</span>
      </Link>
    </li>
  );
}
export function ReadTabs({ value, onChange, count, panelId }) {
  const step = (e) => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { onChange(value === 'all' ? 'unread' : 'all'); e.currentTarget.querySelector('[aria-selected=false]').focus(); } };
  return (
    <div role="tablist" aria-label="Show" onKeyDown={step} className="ui-tabs flex gap-1 border-b border-line px-2">
      {[['all', 'All'], ['unread', 'Unread']].map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={value === key} aria-controls={panelId} tabIndex={value === key ? 0 : -1} onClick={() => onChange(key)}
          className={`ui-tab -mb-px border-b-2 px-2.5 py-2 text-sm font-semibold focus-visible:-outline-offset-2 pointer-coarse:min-h-11 ${value === key ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text'}`}>
          {label}{key === 'unread' && count > 0 && <span className="ml-1 rounded-full bg-sunken px-1.5 tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}
export const CaughtUp = () => <div className="px-4 py-7 text-center text-sm text-muted"><CircleCheck className="mx-auto mb-2 size-7 text-good" aria-hidden /><p>You are all caught up.</p></div>;
export const RowSkeleton = ({ rows }) => <div role="status" aria-label="Loading" className="space-y-4 p-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="flex gap-3"><span className="gh-shimmer size-8 shrink-0 rounded-lg" /><span className="flex-1 space-y-2"><span className="gh-shimmer block h-3 rounded-full" /><span className="gh-shimmer block h-3 w-1/2 rounded-full" /></span></div>)}</div>;
export const LoadFailed = ({ retry }) => <div role="alert" className="px-4 py-7 text-center text-sm text-muted"><CircleAlert className="mx-auto mb-2 size-7 text-bad" aria-hidden /><p>Notifications could not load.</p><button type="button" className={`${linkClass} mt-1`} onClick={retry}>Try again</button></div>;

export function NotificationsPanel({ anchor, onClose }) {
  const { unread } = useShell();
  const [tab, setTab] = useState('all');
  const { data, error, reload } = useApi('/notifications', { filter: tab, limit: 20 });
  const items = (data?.items ?? []).filter((n) => tab === 'all' || !unread.isRead(n));
  return (
    <Popover id="notifications-panel" anchor={anchor} label="Notifications" width={360} onClose={onClose}>
      <PanelHead title="Notifications" text={unread.count ? `${unread.count} unread` : unread.count === 0 && !error ? 'All caught up' : ''}>
        {unread.count > 0 && <button type="button" className={linkClass} onClick={() => unread.markAllRead(data?.items ?? [])}>Mark all as read</button>}
      </PanelHead>
      <ReadTabs value={tab} onChange={setTab} count={unread.count} panelId="notifications-list" />
      <div id="notifications-list" role="tabpanel" aria-label={tab === 'all' ? 'All' : 'Unread'} className="max-h-90 min-h-24 overflow-y-auto">
        {error && !data ? <LoadFailed retry={reload} /> : !data ? <RowSkeleton rows={4} /> : items.length ? <ul key={tab} className="gh-steps p-1">{items.map((n) => <NotificationRow key={n.id} item={n} onOpen={() => onClose(false)} />)}</ul> : <CaughtUp />}
      </div>
      <PanelFoot text="Click one to open it"><Link to="/notifications" onClick={() => onClose(false)} className={linkClass}>See all</Link></PanelFoot>
    </Popover>
  );
}
