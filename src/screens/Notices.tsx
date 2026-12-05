import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Sheet } from '../club';
import type { Notice } from '../types';
import { timeAgo } from '../util';

const BADGE_CACHE = 'rkmn8-badge';   // the service worker's unread counter (public/sw.js)

/**
 * Top-bar emergency beacon: an old-style rotating red light that spins while there are unread
 * notifications. Tapping it opens the list. Opening a screen marks that screen's notifications read.
 */
export function Beacon({ path }: { path: string }) {
  const [list, setList] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => api.listNotices().then(setList).catch(() => {}), []);
  useEffect(() => {
    load();
    const off = api.subscribe('notifications', load);
    const onShow = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { off(); document.removeEventListener('visibilitychange', onShow); };
  }, [load]);

  const unread = list.filter((n) => !n.read_at);

  // Being on the screen a notification points to counts as reading it.
  useEffect(() => {
    const here = unread.filter((n) => n.url === `/${path}`).map((n) => n.id);
    if (here.length) markRead(here);
  }, [path, list]);  // eslint-disable-line react-hooks/exhaustive-deps

  // The home-screen icon badge shows the same unread count; pushes count up from here.
  useEffect(() => {
    if (document.visibilityState !== 'visible') return;
    const n = unread.length;
    (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {});
    if ('caches' in window) caches.open(BADGE_CACHE).then((c) => c.put('/count', new Response(String(n)))).catch(() => {});
  }, [unread.length]);

  function markRead(ids: string[]) {
    const now = new Date().toISOString();
    setList((l) => l.map((n) => (ids.includes(n.id) ? { ...n, read_at: n.read_at ?? now } : n)));
    api.markNoticesRead(ids).catch(() => {});
  }
  function openNotice(n: Notice) {
    markRead([n.id]);
    setOpen(false);
    if (n.url.startsWith('/#')) location.hash = n.url.slice(2);
  }

  const on = unread.length > 0;
  return (
    <>
      <button className={`beacon ${on ? 'on' : ''}`} onClick={() => setOpen(true)}
        aria-label={on ? `${unread.length} unread notification${unread.length === 1 ? '' : 's'}` : 'Notifications'}>
        <span className="beacon-glow" aria-hidden />
        <span className="beacon-dome" aria-hidden><span className="beacon-sweep" /><span className="beacon-shine" /></span>
        <span className="beacon-base" aria-hidden />
        {on && <span className="beacon-count">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <Sheet title="Notifications" onClose={() => setOpen(false)}>
          {on && (
            <button className="link" style={{ marginBottom: 6 }} onClick={() => markRead(unread.map((n) => n.id))}>
              Mark all as read
            </button>
          )}
          {list.map((n) => (
            <button key={n.id} className={`card inbox-item ${n.read_at ? '' : 'unread'}`} onClick={() => openNotice(n)}>
              <span className="inbox-dot" aria-hidden />
              <span className="grow">
                <b>{n.title}</b>
                {n.body && <span className="inbox-body">{n.body}</span>}
                <span className="muted small">{timeAgo(n.created_at)}</span>
              </span>
            </button>
          ))}
          {!list.length && <p className="muted">No notifications yet. Dispatches, new events, chat posts and tags will show up here.</p>}
        </Sheet>
      )}
    </>
  );
}
