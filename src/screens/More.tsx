import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { resetDemo } from '../api-demo';
import { Avatar, displayName, Sheet, useAction, useClub } from '../club';
import { enablePush, pushState, type PushState } from '../push';
import type { Doc, Profile, Seat } from '../types';
import { IBell, IChevron, IDoc, IInstall, IMail, IOut, IPhone, IShield, IStar, IText, IUser, IUsers, ISearch } from '../icons';
import { fmtDate } from '../util';

type Page = 'officers' | 'directory' | 'bylaws' | 'profile' | 'members' | null;

export function MoreScreen({ page, go }: { page: Page; go(p: Page): void }) {
  const { isOfficer, members } = useClub();
  const pendingCount = [...members.values()].filter((m) => m.status === 'pending').length;

  if (page === 'officers') return <Officers />;
  if (page === 'directory') return <Directory />;
  if (page === 'bylaws') return <Bylaws />;
  if (page === 'profile') return <MyProfile />;
  if (page === 'members' && isOfficer) return <ManageMembers />;

  return (
    <div className="screen">
      <div className="menu card">
        <button onClick={() => go('officers')}><IStar /> Officers <span className="chev"><IChevron /></span></button>
        <button onClick={() => go('directory')}><IUsers /> Member directory <span className="chev"><IChevron /></span></button>
        <button onClick={() => go('bylaws')}><IDoc /> Bylaws &amp; documents <span className="chev"><IChevron /></span></button>
        <button onClick={() => go('profile')}><IUser /> My profile &amp; notifications <span className="chev"><IChevron /></span></button>
      </div>
      {isOfficer && (
        <>
          <h3 className="section-title">Officers only</h3>
          <div className="menu card">
            <button onClick={() => go('members')}>
              <IShield /> Approve &amp; manage members {pendingCount > 0 && <span className="pill">{pendingCount} new</span>}
              <span className="chev"><IChevron /></span>
            </button>
          </div>
        </>
      )}
      <InstallHelp />
      <div className="stack">
        <button className="btn ghost" onClick={() => api.signOut()}><IOut width={18} height={18} /> Sign out</button>
        {api.demo && <button className="btn ghost small" onClick={resetDemo}>Reset demo data</button>}
      </div>
    </div>
  );
}

function Officers() {
  const { isOfficer, members } = useClub();
  const [seats, setSeats] = useState<Seat[]>([]);
  const [editing, setEditing] = useState(false);
  const load = () => api.listSeats().then(setSeats);
  useEffect(() => { load(); }, []);

  return (
    <div className="screen">
      {seats.map((s) => {
        const p = s.profile_id ? members.get(s.profile_id) : null;
        return (
          <div key={s.id} className="card officer">
            <Avatar p={p} size={60} />
            <div className="grow">
              <div className="seat">{s.title}</div>
              <div>{p ? displayName(p) : <span className="muted">Open seat</span>}</div>
              {p && <Contact p={p} />}
            </div>
          </div>
        );
      })}
      {isOfficer && <button className="btn ghost" onClick={() => setEditing(true)}>Edit officer seats</button>}
      {editing && <SeatEditor seats={seats} onClose={() => { setEditing(false); load(); }} />}
    </div>
  );
}

function SeatEditor({ seats, onClose }: { seats: Seat[]; onClose(): void }) {
  const { members } = useClub();
  const [rows, setRows] = useState(seats.map((s) => ({ ...s })));
  const [newTitle, setNewTitle] = useState('');
  const { busy, run } = useAction();
  const active = [...members.values()].filter((m) => m.status === 'active');

  return (
    <Sheet title="Officer seats" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            for (const r of rows) await api.saveSeat(r);
            for (const s of seats) if (!rows.find((r) => r.id === s.id)) await api.deleteSeat(s.id);
            if (newTitle.trim()) await api.saveSeat({ title: newTitle.trim(), sort_order: rows.length + 1, profile_id: null });
            onClose();
          }, 'Officers updated');
        }}
      >
        {rows.map((r, i) => (
          <div key={r.id} className="seat-row">
            <input value={r.title} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} aria-label="Seat title" />
            <select value={r.profile_id ?? ''} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, profile_id: e.target.value || null } : x)))}>
              <option value="">— Open —</option>
              {active.map((m) => <option key={m.id} value={m.id}>{m.full_name || m.email}</option>)}
            </select>
            <button type="button" className="icon-btn" aria-label="Remove seat" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <label>Add a seat <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Secretary, Sgt at Arms" /></label>
        <p className="muted small">Holding a seat here is just for display. To let someone post headlines and events, make them an officer under “Approve &amp; manage members”.</p>
        <button className="btn" disabled={busy}>Save</button>
      </form>
    </Sheet>
  );
}

function Contact({ p }: { p: Profile }) {
  return (
    <div className="contact">
      {p.show_phone && p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}><IPhone /> Call</a>}
      {p.show_phone && p.phone && <a href={`sms:${p.phone.replace(/[^\d+]/g, '')}`}><IText /> Text</a>}
      {p.show_email && <a href={`mailto:${p.email}`}><IMail /> Email</a>}
    </div>
  );
}

function Directory() {
  const { members } = useClub();
  const [q, setQ] = useState('');
  const list = [...members.values()]
    .filter((m) => m.status === 'active')
    .filter((m) => `${m.full_name} ${m.road_name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="screen">
      <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${list.length} members…`} />
      {list.map((m) => (
        <div key={m.id} className="card person">
          <Avatar p={m} size={48} />
          <div className="grow">
            <b>{m.full_name || m.email}</b>
            {m.road_name && <div className="muted small">“{m.road_name}”</div>}
            <Contact p={m} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Bylaws() {
  const { isOfficer } = useClub();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [title, setTitle] = useState('Chapter Bylaws');
  const fileRef = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const load = () => api.listDocs().then(setDocs);
  useEffect(() => { load(); }, []);

  return (
    <div className="screen">
      {docs.map((d) => (
        <div key={d.id} className="card doc">
          <a href={d.url} target="_blank" rel="noreferrer" className="grow">
            <IDoc /><span><b>{d.title}</b>
            <span className="muted small block">Updated {fmtDate(d.updated_at, { year: 'numeric' })}</span></span>
          </a>
          {isOfficer && (
            <button className="link danger-text" onClick={() => confirm(`Delete “${d.title}”?`) && run(async () => { await api.deleteDoc(d.id); load(); })}>Delete</button>
          )}
        </div>
      ))}
      {!docs.length && <p className="muted">No documents yet.</p>}
      {isOfficer && (
        <form
          className="card form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = fileRef.current?.files?.[0];
            run(async () => {
              if (!f) throw new Error('Choose a file');
              await api.uploadDoc(title.trim() || f.name, f);
              fileRef.current!.value = '';
              load();
            }, 'Uploaded');
          }}
        >
          <b>Upload a document</b>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,image/*" />
          <button className="btn small" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
        </form>
      )}
    </div>
  );
}

function MyProfile() {
  const { me, reloadMe, reloadMembers } = useClub();
  const [f, setF] = useState({ ...me });
  const [push, setPush] = useState<PushState | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  useEffect(() => { pushState().then(setPush); }, []);

  return (
    <div className="screen">
      <div className="card form">
        <div className="eyebrow"><IBell width={14} height={14} style={{ verticalAlign: '-2px' }} /> Notifications</div>
        {push === 'on' && <p>✅ Notifications are on for this phone.</p>}
        {push === 'off' && (
          <button className="btn" disabled={busy} onClick={() => run(async () => { await enablePush(); setPush(await pushState()); }, 'Notifications on')}>
            <IBell width={18} height={18} /> Turn on notifications
          </button>
        )}
        {push === 'needs-install' && <p>On iPhone, first add this app to your Home Screen (see “Install the app” on the More tab), then open it from there and come back here.</p>}
        {push === 'denied' && <p>Notifications are blocked. Turn them on in your phone’s Settings for this app, then reopen it.</p>}
        {push === 'unsupported' && <p>This browser can’t receive notifications. Try Chrome on Android or Safari on iPhone.</p>}
      </div>

      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => { await api.updateMe(f); await reloadMe(); await reloadMembers(); }, 'Saved');
        }}
      >
        <div className="row gap">
          <Avatar p={me} size={64} />
          <button type="button" className="btn ghost small" onClick={() => fileRef.current?.click()}>Change photo</button>
          <input ref={fileRef} type="file" accept="image/*" hidden
            onChange={(e) => { const file = e.target.files?.[0]; if (file) run(async () => { await api.uploadAvatar(file); await reloadMe(); await reloadMembers(); }, 'Photo updated'); }} />
        </div>
        <label>Full name<input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></label>
        <label>Road name <span className="muted">(optional)</span><input value={f.road_name} onChange={(e) => setF({ ...f, road_name: e.target.value })} /></label>
        <label>Cell phone<input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label>Email<input value={me.email} disabled /></label>
        <label className="check"><input type="checkbox" checked={f.show_phone} onChange={(e) => setF({ ...f, show_phone: e.target.checked })} /> Show my phone in the member directory</label>
        <label className="check"><input type="checkbox" checked={f.show_email} onChange={(e) => setF({ ...f, show_email: e.target.checked })} /> Show my email in the member directory</label>
        <button className="btn" disabled={busy}>Save</button>
      </form>
    </div>
  );
}

function ManageMembers() {
  const { me, members, reloadMembers } = useClub();
  const { busy, run } = useAction();
  const all = [...members.values()];
  const pending = all.filter((m) => m.status === 'pending');
  const active = all.filter((m) => m.status === 'active');
  const inactive = all.filter((m) => m.status === 'inactive');
  const act = (fn: () => Promise<void>, msg: string) => run(async () => { await fn(); await reloadMembers(); }, msg);

  const Row = ({ m, children }: { m: Profile; children: React.ReactNode }) => (
    <div className="card person">
      <Avatar p={m} size={44} />
      <div className="grow">
        <b>{m.full_name || '(no name yet)'}</b>
        <div className="muted small">{m.email}{m.phone && ` · ${m.phone}`}</div>
        <div className="actions">{children}</div>
      </div>
    </div>
  );

  return (
    <div className="screen">
      <h3 className="section-title">Waiting for approval ({pending.length})</h3>
      {!pending.length && <p className="muted">No one waiting. New people appear here after they sign in for the first time.</p>}
      {pending.map((m) => (
        <Row key={m.id} m={m}>
          <button className="btn small" disabled={busy} onClick={() => act(() => api.updateMember(m.id, { status: 'active' }), 'Approved')}>Approve</button>
          <button className="btn ghost small" disabled={busy} onClick={() => confirm('Deny this request?') && act(() => api.updateMember(m.id, { status: 'inactive' }), 'Denied')}>Deny</button>
        </Row>
      ))}

      <h3 className="section-title">Members ({active.length})</h3>
      {active.map((m) => (
        <Row key={m.id} m={m}>
          {m.role === 'officer' ? <span className="pill">Officer</span> : null}
          {m.id !== me.id && (
            <>
              <button className="link" disabled={busy}
                onClick={() => act(() => api.updateMember(m.id, { role: m.role === 'officer' ? 'member' : 'officer' }), 'Updated')}>
                {m.role === 'officer' ? 'Remove officer rights' : 'Make officer'}
              </button>
              <button className="link danger-text" disabled={busy}
                onClick={() => confirm(`Mark ${m.full_name || m.email} inactive? They will lose access.`) && act(() => api.updateMember(m.id, { status: 'inactive', role: 'member' }), 'Marked inactive')}>
                Deactivate
              </button>
            </>
          )}
        </Row>
      ))}

      {inactive.length > 0 && (
        <>
          <h3 className="section-title">Inactive ({inactive.length})</h3>
          {inactive.map((m) => (
            <Row key={m.id} m={m}>
              <button className="link" disabled={busy} onClick={() => act(() => api.updateMember(m.id, { status: 'active' }), 'Reactivated')}>Reactivate</button>
            </Row>
          ))}
        </>
      )}
      <p className="muted small">Officers can post headlines and events, approve photos, and manage members.</p>
    </div>
  );
}

function InstallHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="card install" onClick={() => setOpen(true)}>
        <IInstall width={28} height={28} />
        <span><b>Install the app on your phone</b>
        <span className="muted small block">One minute. Needed for notifications on iPhone.</span></span>
      </button>
      {open && (
        <Sheet title="Install the app" onClose={() => setOpen(false)}>
          <h3>iPhone</h3>
          <ol>
            <li>Open this page in <b>Safari</b>.</li>
            <li>Tap the <b>Share</b> button (square with arrow).</li>
            <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
            <li>Open RKMN8 from your Home Screen and turn on notifications under My profile.</li>
          </ol>
          <h3>Android</h3>
          <ol>
            <li>Open this page in <b>Chrome</b>.</li>
            <li>Tap the <b>⋮</b> menu → <b>Install app</b> (or <b>Add to Home screen</b>).</li>
            <li>Open RKMN8 and turn on notifications under My profile.</li>
          </ol>
        </Sheet>
      )}
    </>
  );
}
