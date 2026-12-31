// featureos:global-header@1.0.0
import { useEffect, useRef, useState } from 'react';
import { CaughtUp, LoadFailed, NotificationRow, ReadTabs, RowSkeleton } from '@/components/header/Notifications';
import { useShell } from '@/components/header/Shell';
import { Button, Card, PageHeader } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { useTitle } from '@/lib/hooks';

const SIZE = 20;
function List({ filter }) {
  const { unread } = useShell();
  const toast = useToast();
  const [state, setState] = useState({ items: null, next: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const list = useRef(null);
  useEffect(() => {
    const stop = new AbortController();
    api.get('/notifications', { filter, limit: SIZE }, { signal: stop.signal })
      .then((r) => setState({ items: r.data.items, next: r.data.nextCursor, error: null }))
      .catch((error) => { if (!stop.signal.aborted) setState((s) => ({ ...s, error })); });
    return () => stop.abort();
  }, [filter, attempt, unread.allReadCount]);
  const more = async () => {
    setBusy(true);
    try {
      const { data } = await api.get('/notifications', { filter, limit: SIZE, cursor: state.next });
      setState((s) => ({ items: [...s.items, ...data.items.filter((n) => !s.items.some((x) => x.id === n.id))], next: data.nextCursor, error: null }));
      const from = list.current?.children.length ?? 0;
      requestAnimationFrame(() => list.current?.children[from]?.querySelector('a')?.focus({ preventScroll: true })); // the button may be gone
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  if (!state.items) return state.error ? <LoadFailed retry={() => { setState({ items: null, next: null, error: null }); setAttempt((n) => n + 1); }} /> : <RowSkeleton rows={6} />;
  const items = filter === 'unread' ? state.items.filter((n) => !unread.isRead(n)) : state.items;
  return (
    <>
      {items.length ? <ul ref={list} className="p-1.5">{items.map((n) => <NotificationRow key={n.id} item={n} />)}</ul> : !state.next && <CaughtUp />}
      {state.next && <div className="flex justify-center border-t border-line p-3"><Button size="sm" variant="secondary" busy={busy} onClick={more}>Show more</Button></div>}
    </>
  );
}

export default function Notifications() {
  useTitle('Notifications');
  const { unread } = useShell();
  const [tab, setTab] = useState('all');
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Notifications" text={unread.count ? `${unread.count} unread` : unread.count === 0 ? 'All caught up' : null}>{unread.count > 0 && <Button variant="secondary" onClick={() => unread.markAllRead([])}>Mark all as read</Button>}</PageHeader>
      <Card flush><ReadTabs value={tab} onChange={setTab} count={unread.count} panelId="notifications-page-list" /><div id="notifications-page-list" role="tabpanel" aria-label={tab === 'all' ? 'All' : 'Unread'}><List key={tab} filter={tab} /></div></Card>
    </div>
  );
}
