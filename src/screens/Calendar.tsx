import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Sheet, TopAction, useAction, useClub } from '../club';
import { IChevron, IChevronL, IClock, IDownload, IEdit, INav, IPin, IPlus, ISync } from '../icons';
import { IphoneCard } from './IphoneCard';
import { CATEGORY, type ClubEvent, type EventCategory } from '../types';
import {
  dayKey, downloadIcs, fmtDate, fmtTime, fmtWhen, fromLocalInput, googleCalUrl, mapsUrl, sameDay, toLocalInput,
} from '../util';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function CalendarScreen({ openId, onOpen }: { openId: string | null; onOpen(id: string | null): void }) {
  const { isOfficer } = useClub();
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [view, setView] = useState<'month' | 'list'>('month');
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => new Date());
  const [hidden, setHidden] = useState<Set<EventCategory>>(new Set());
  const [editing, setEditing] = useState<Partial<ClubEvent> | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);

  const load = useCallback(() => api.listEvents().then(setEvents), []);
  useEffect(() => {
    load();
    return api.subscribe('events', load);
  }, [load]);

  const visible = useMemo(() => events.filter((e) => !hidden.has(e.category)), [events, hidden]);

  const byDay = useMemo(() => {
    const m = new Map<string, ClubEvent[]>();
    for (const e of visible) {
      const s = new Date(e.starts_at);
      const end = e.ends_at ? new Date(e.ends_at) : s;
      for (let d = new Date(s.getFullYear(), s.getMonth(), s.getDate()); d <= end || sameDay(d, s); d.setDate(d.getDate() + 1)) {
        const k = dayKey(d);
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push(e);
        if (m.size > 5000) break;
      }
    }
    return m;
  }, [visible]);

  const cells = useMemo(() => {
    const first = new Date(month);
    first.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
  }, [month]);

  const today = new Date();
  const upcoming = visible.filter((e) => new Date(e.ends_at ?? e.starts_at) >= new Date(today.toDateString()));
  const nextRide = events.find((e) => e.category === 'our_ride' && new Date(e.starts_at) >= today);
  const openEvent = openId ? events.find((e) => e.id === openId) : null;
  const dayEvents = byDay.get(dayKey(selected)) ?? [];

  const shiftMonth = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const toggle = (c: EventCategory) => {
    const h = new Set(hidden);
    if (h.has(c)) h.delete(c);
    else h.add(c);
    setHidden(h);
  };

  return (
    <div className="screen">
      <IphoneCard />
      {nextRide && <RideCountdown ev={nextRide} onOpen={() => onOpen(nextRide.id)} />}

      <div className="row gap">
        <div className="seg">
          <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Month</button>
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Upcoming</button>
        </div>
        <button className="btn ghost small" style={{ marginLeft: 'auto' }} onClick={() => setSyncOpen(true)}><ISync width={16} height={16} /> Sync</button>
      </div>

      <div className="chips">
        {(Object.keys(CATEGORY) as EventCategory[]).map((c) => (
          <button key={c} className={`chip ${hidden.has(c) ? 'off' : ''}`} onClick={() => toggle(c)}>
            <i style={{ background: CATEGORY[c].color }} /> {CATEGORY[c].label}
          </button>
        ))}
      </div>

      {view === 'month' ? (
        <>
          <div className="card cal">
            <div className="cal-head">
              <button className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Previous month"><IChevronL /></button>
              <h2>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
              <button className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month"><IChevron /></button>
            </div>
            <div className="cal-grid">
              {WEEKDAYS.map((w, i) => <div key={i} className="cal-wd">{w}</div>)}
              {cells.map((d) => {
                const evs = byDay.get(dayKey(d)) ?? [];
                const cls = [
                  'cal-day',
                  d.getMonth() !== month.getMonth() && 'other',
                  sameDay(d, today) && 'today',
                  sameDay(d, selected) && 'sel',
                ].filter(Boolean).join(' ');
                return (
                  <button key={d.toISOString()} className={cls} onClick={() => setSelected(d)}>
                    <span>{d.getDate()}</span>
                    <span className="dots">
                      {evs.slice(0, 3).map((e) => <i key={e.id} style={{ background: CATEGORY[e.category].color }} />)}
                    </span>
                  </button>
                );
              })}
            </div>
            {!sameDay(month, new Date(today.getFullYear(), today.getMonth(), 1)) && (
              <button
                className="btn ghost small center"
                onClick={() => {
                  setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                  setSelected(today);
                }}
              >
                Back to today
              </button>
            )}
          </div>

          <h3 className="section-title">{fmtDate(selected.toISOString(), { weekday: 'long', month: 'long' })}</h3>
          {dayEvents.length ? (
            dayEvents.map((e) => <EventRow key={e.id} ev={e} onOpen={() => onOpen(e.id)} />)
          ) : (
            <p className="muted">Nothing scheduled.</p>
          )}
        </>
      ) : (
        <UpcomingList events={upcoming} onOpen={onOpen} />
      )}

      {isOfficer && (
        <TopAction>
        <button
          className="top-btn"
          onClick={() => {
            const s = new Date(selected);
            s.setHours(19, 0, 0, 0);
            if (s < new Date()) s.setDate(new Date().getDate() + 1);
            setEditing({ starts_at: s.toISOString(), category: 'meeting' });
          }}
        >
          <IPlus width={18} height={18} /> Event
        </button>
        </TopAction>
      )}

      {openEvent && !editing && (
        <EventSheet ev={openEvent} onClose={() => onOpen(null)} onEdit={() => setEditing(openEvent)} />
      )}
      {editing && (
        <EventForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            setEditing(null);
            load();
            onOpen(id);
          }}
          onDeleted={() => {
            setEditing(null);
            onOpen(null);
            load();
          }}
        />
      )}
      {syncOpen && <SyncSheet onClose={() => setSyncOpen(false)} />}
    </div>
  );
}

function RideCountdown({ ev, onOpen }: { ev: ClubEvent; onOpen(): void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, new Date(ev.starts_at).getTime() - now);
  const parts: [number, string][] = [
    [Math.floor(ms / 86400_000), 'Days'],
    [Math.floor(ms / 3600_000) % 24, 'Hrs'],
    [Math.floor(ms / 60_000) % 60, 'Min'],
    [Math.floor(ms / 1000) % 60, 'Sec'],
  ];
  return (
    <button className="ride-hero" onClick={onOpen}>
      <img className="wm" src="/logo.png" alt="" />
      <div className="eyebrow">Annual Ride · Kickstands up in</div>
      <div className="ride-title">{ev.title}</div>
      <div className="when">{fmtWhen(ev)}{ev.location_name && ` · ${ev.location_name}`}</div>
      <div className="clock">
        {parts.map(([n, l]) => (
          <div key={l}><b>{String(n).padStart(2, '0')}</b><span>{l}</span></div>
        ))}
      </div>
    </button>
  );
}

function EventRow({ ev, onOpen }: { ev: ClubEvent; onOpen(): void }) {
  return (
    <button className="card event-row" onClick={onOpen}>
      <span className="bar" style={{ background: CATEGORY[ev.category].color }} />
      <div className="grow">
        <div className="event-title">{ev.title}</div>
        <div className="muted small">
          {ev.all_day ? 'All day' : fmtTime(ev.starts_at)}
          {ev.location_name && ` · ${ev.location_name}`}
        </div>
      </div>
      <span className="chev"><IChevron /></span>
    </button>
  );
}

function UpcomingList({ events, onOpen }: { events: ClubEvent[]; onOpen(id: string): void }) {
  if (!events.length) return <p className="muted">No upcoming events.</p>;
  let lastMonth = '';
  return (
    <div>
      {events.map((e) => {
        const d = new Date(e.starts_at);
        const m = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        const header = m !== lastMonth ? <h3 className="section-title">{m}</h3> : null;
        lastMonth = m;
        return (
          <div key={e.id}>
            {header}
            <button className="card event-row" onClick={() => onOpen(e.id)}>
              <div className="datebox" style={{ borderColor: CATEGORY[e.category].color }}>
                <span>{d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                <b>{d.getDate()}</b>
              </div>
              <div className="grow">
                <div className="event-title">{e.title}</div>
                <div className="muted small">
                  {e.all_day ? 'All day' : fmtTime(e.starts_at)}
                  {e.location_name && ` · ${e.location_name}`}
                </div>
              </div>
              <span className="chev"><IChevron /></span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function EventSheet({ ev, onClose, onEdit }: { ev: ClubEvent; onClose(): void; onEdit(): void }) {
  const { isOfficer } = useClub();
  const map = mapsUrl(ev);
  return (
    <Sheet title="Event" onClose={onClose}>
      <div className="eyebrow ev-type"><i style={{ background: CATEGORY[ev.category].color }} />{CATEGORY[ev.category].label}</div>
      <h2 className="ev-h">{ev.title}</h2>
      <div className="ev-fact"><IClock /><div>{fmtWhen(ev)}</div></div>
      {(ev.location_name || ev.address) && (
        <div className="ev-fact">
          <IPin />
          <div>
            {ev.location_name}
            {ev.address && <span className="muted block small">{ev.address}</span>}
          </div>
        </div>
      )}
      {ev.details && <p className="pre ev-details">{ev.details}</p>}
      <div className="stack">
        {map && <a className="btn" href={map} target="_blank" rel="noreferrer"><INav width={18} height={18} /> Directions</a>}
        <div className="btn-row">
          <button className="btn ghost" onClick={() => downloadIcs(ev)}><IDownload width={18} height={18} /> iPhone · Outlook</button>
          <a className="btn ghost" href={googleCalUrl(ev)} target="_blank" rel="noreferrer"><IDownload width={18} height={18} /> Google</a>
        </div>
        {isOfficer && <button className="btn ghost" onClick={onEdit}><IEdit width={18} height={18} /> Edit event</button>}
      </div>
    </Sheet>
  );
}

function EventForm({
  initial, onClose, onSaved, onDeleted,
}: { initial: Partial<ClubEvent>; onClose(): void; onSaved(id: string): void; onDeleted(): void }) {
  const { busy, run } = useAction();
  const isNew = !initial.id;
  const start0 = initial.starts_at ?? new Date().toISOString();
  const [f, setF] = useState({
    title: initial.title ?? '',
    category: (initial.category ?? 'meeting') as EventCategory,
    all_day: initial.all_day ?? false,
    start: toLocalInput(start0),
    end: initial.ends_at ? toLocalInput(initial.ends_at) : '',
    location_name: initial.location_name ?? '',
    address: initial.address ?? '',
    details: initial.details ?? '',
    notify: isNew,
    repeat: 0,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });

  async function save() {
    if (!f.title.trim()) throw new Error('Give the event a name');
    if (!f.start) throw new Error('Pick a start date');
    const base = {
      title: f.title.trim(), category: f.category, all_day: f.all_day,
      location_name: f.location_name.trim(), address: f.address.trim(), details: f.details.trim(),
    };
    const startIso = f.all_day ? fromLocalInput(f.start.slice(0, 10) + 'T12:00') : fromLocalInput(f.start);
    const endIso = f.end
      ? f.all_day ? fromLocalInput(f.end.slice(0, 10) + 'T12:00') : fromLocalInput(f.end)
      : null;
    if (endIso && endIso < startIso) throw new Error('End is before start');
    const id = await api.saveEvent({ ...base, id: initial.id, starts_at: startIso, ends_at: endIso });

    // Repeat monthly on the same week + weekday (e.g. "2nd Tuesday")
    if (isNew && f.repeat > 0) {
      const s = new Date(startIso);
      const nth = Math.ceil(s.getDate() / 7);
      const dur = endIso ? new Date(endIso).getTime() - s.getTime() : null;
      for (let i = 1; i <= f.repeat; i++) {
        const d = new Date(s.getFullYear(), s.getMonth() + i, 1, s.getHours(), s.getMinutes());
        while (d.getDay() !== s.getDay()) d.setDate(d.getDate() + 1);
        d.setDate(d.getDate() + 7 * (nth - 1));
        if (d.getMonth() !== (s.getMonth() + i) % 12) d.setDate(d.getDate() - 7); // "5th" → last
        await api.saveEvent({
          ...base, starts_at: d.toISOString(), ends_at: dur ? new Date(d.getTime() + dur).toISOString() : null,
        });
      }
    }
    if (f.notify) await api.sendPush('event', id);
    onSaved(id);
  }

  const nthLabel = (() => {
    const d = new Date(f.start || start0);
    const n = Math.ceil(d.getDate() / 7);
    return `${['1st', '2nd', '3rd', '4th', 'last'][n - 1]} ${d.toLocaleDateString('en-US', { weekday: 'long' })}`;
  })();

  return (
    <Sheet title={isNew ? 'New event' : 'Edit event'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          run(save, isNew ? 'Event added' : 'Event saved');
        }}
      >
        <label>Event name<input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Chapter Meeting" autoFocus /></label>
        <label>Type
          <select value={f.category} onChange={(e) => set('category', e.target.value as EventCategory)}>
            {(Object.keys(CATEGORY) as EventCategory[]).map((c) => <option key={c} value={c}>{CATEGORY[c].label}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={f.all_day} onChange={(e) => set('all_day', e.target.checked)} /> All day / multi-day</label>
        <div className="two">
          <label>Starts
            <input type={f.all_day ? 'date' : 'datetime-local'} value={f.all_day ? f.start.slice(0, 10) : f.start}
              onChange={(e) => set('start', f.all_day ? e.target.value + 'T12:00' : e.target.value)} />
          </label>
          <label>Ends <span className="muted">(optional)</span>
            <input type={f.all_day ? 'date' : 'datetime-local'} value={f.all_day ? f.end.slice(0, 10) : f.end}
              onChange={(e) => set('end', e.target.value ? (f.all_day ? e.target.value + 'T12:00' : e.target.value) : '')} />
          </label>
        </div>
        <label>Place name<input value={f.location_name} onChange={(e) => set('location_name', e.target.value)} placeholder="Station 1, Legion, Dealer…" /></label>
        <label>Address<input value={f.address} onChange={(e) => set('address', e.target.value)} placeholder="Street, City, MN" /></label>
        <label>Details<textarea rows={4} value={f.details} onChange={(e) => set('details', e.target.value)} placeholder="KSU time, route, cost, who to contact…" /></label>
        {isNew && (
          <label>Repeat
            <select value={f.repeat} onChange={(e) => set('repeat', Number(e.target.value))}>
              <option value={0}>Does not repeat</option>
              <option value={5}>Monthly on the {nthLabel}, next 6 months</option>
              <option value={11}>Monthly on the {nthLabel}, next 12 months</option>
            </select>
          </label>
        )}
        <label className="check"><input type="checkbox" checked={f.notify} onChange={(e) => set('notify', e.target.checked)} /> Send a notification to all members</label>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save event'}</button>
        {!isNew && (
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => confirm('Delete this event for everyone?') && run(async () => { await api.deleteEvent(initial.id!); onDeleted(); }, 'Event deleted')}
          >
            Delete event
          </button>
        )}
      </form>
    </Sheet>
  );
}

function SyncSheet({ onClose }: { onClose(): void }) {
  const { isOfficer, toast } = useClub();
  const [url, setUrl] = useState<string | null>(null);
  const { run } = useAction();
  useEffect(() => {
    api.calendarFeedUrl().then(setUrl);
  }, []);
  // Apple Calendar wants webcal://. Outlook rejects webcal:// as "not secure" and needs the https:// link.
  const webcal = url?.replace(/^https?:/, 'webcal:');
  const name = encodeURIComponent('Red Knights MN 8');
  const google = url ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal!)}` : '';
  const outlookPersonal = url ? `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${name}` : '';
  const outlookWork = url ? `https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${name}` : '';
  const copy = () => navigator.clipboard.writeText(url!).then(() => toast('Secure link copied'));

  return (
    <Sheet title="Sync to my calendar" onClose={onClose}>
      <p>Subscribe once and every club event shows up in your calendar. Changes officers make update automatically.</p>
      {api.demo || !url ? (
        <p className="notice">The sync link turns on once the app is connected to the club’s account. (You’re looking at the demo.)</p>
      ) : (
        <div className="stack">
          <h3 className="sync-h">Outlook</h3>
          <div className="btn-row">
            <a className="btn" href={outlookPersonal} target="_blank" rel="noreferrer">Outlook.com</a>
            <a className="btn" href={outlookWork} target="_blank" rel="noreferrer">Work / Microsoft 365</a>
          </div>
          <p className="muted small">
            Sign in if asked, then tap <b>Import</b> (or <b>Subscribe</b>). It shows up in the Outlook app on your phone and computer.
            Outlook app on a computer instead: <b>Add calendar → Subscribe from web</b> (classic Outlook: <b>Add Calendar → From Internet</b>)
            and paste the link from <b>Copy secure link</b> below.
          </p>

          <h3 className="sync-h">iPhone / Apple Calendar</h3>
          <a className="btn ghost" href={webcal}>Subscribe in Apple Calendar</a>

          <h3 className="sync-h">Google Calendar (Android)</h3>
          <a className="btn ghost" href={google} target="_blank" rel="noreferrer">Add to Google Calendar</a>
          <p className="muted small">
            Tap <b>Add</b>. On Android, open Google Calendar → Settings and make sure “Red Knights MN 8” is turned on so it syncs to your phone.
          </p>

          <button className="btn ghost" onClick={copy}>Copy secure link (https)</button>
          <p className="muted small">
            Outlook and Google check for updates every few hours, so a new event can take a little while to appear. Keep this link within the club.
          </p>
          {isOfficer && (
            <button
              className="btn ghost small"
              onClick={() =>
                confirm('Make a new link? Everyone will need to subscribe again. Use this only if the link got out.') &&
                run(async () => { await api.resetCalendarFeed(); setUrl(await api.calendarFeedUrl()); }, 'New link made')
              }
            >
              Officers: reset the link
            </button>
          )}
        </div>
      )}
      <p className="muted small">You can also add single events from each event’s page.</p>
    </Sheet>
  );
}
