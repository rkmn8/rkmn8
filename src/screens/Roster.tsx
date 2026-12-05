import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Avatar, Sheet, TopAction, useAction, useClub } from '../club';
import { IMail, IPhone, IPlus, ISearch, IText } from '../icons';
import type { DirectoryEntry, Profile, RosterRow } from '../types';
import { timeAgo } from '../util';
import { InviteTemplates } from './InviteTemplates';

import { APP_URL } from '../config';
export { APP_URL };
export const INVITE_TEXT = `You're invited to the MN Red Knights Chapter 8 app. Sign in with your email at ${APP_URL}`;
export const OFFICES = ['President', 'Vice-President', 'Secretary', 'Treasurer', 'Quartermaster', 'Road Captain'];
const CATEGORIES = ['Active', 'Charter', 'Social', 'Compassionate Honorary Member'];

const digits = (p: string | null | undefined) => (p ?? '').replace(/[^\d+]/g, '');
/** Opens the officer's own Messages app with the invite prefilled. `?&body=` works on both iPhone and Android. */
export const smsInviteHref = (phone: string | null) => `sms:${digits(phone)}?&body=${encodeURIComponent(INVITE_TEXT)}`;
export const mailtoInviteHref = (email: string | null) =>
  `mailto:${email ?? ''}?subject=${encodeURIComponent('Your invite to the RKMN8 app')}&body=${encodeURIComponent(
    `${INVITE_TEXT}\n\nOpen the link, enter this email address, and you'll get a 6-digit sign-in code.`,
  )}`;

function Contacts({ phone, email }: { phone: string | null; email: string | null }) {
  if (!phone && !email) return null;
  return (
    <div className="contact">
      {phone && <a href={`tel:${digits(phone)}`}><IPhone /> Call</a>}
      {phone && <a href={`sms:${digits(phone)}`}><IText /> Text</a>}
      {email && <a href={`mailto:${email}`}><IMail /> Email</a>}
    </div>
  );
}

// ───────── Member directory (everyone on the roster, no addresses) ─────────
export function Directory() {
  const { members } = useClub();
  const [rows, setRows] = useState<DirectoryEntry[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { api.listDirectory().then(setRows).catch(() => setRows([])); }, []);

  const list = (rows ?? []).filter((r) => {
    const p = r.profile_id ? members.get(r.profile_id) : undefined;
    return `${r.first_name} ${r.last_name} ${p?.road_name ?? ''} ${r.office ?? ''} ${r.city ?? ''}`
      .toLowerCase().includes(q.toLowerCase());
  });
  const onApp = (rows ?? []).filter((r) => r.has_account).length;

  return (
    <div className="screen">
      <div className="search-wrap">
        <ISearch width={18} height={18} />
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${rows?.length ?? ''} members…`} />
      </div>
      {rows && <p className="muted small intro">{rows.length} members · {onApp} on the app</p>}
      {list.map((r) => {
        const p: Profile | undefined = r.profile_id ? members.get(r.profile_id) : undefined;
        const name = `${r.first_name} ${r.last_name}`;
        // A linked member's own privacy choices win over the roster.
        const phone = p && !p.show_phone ? null : (p?.phone || r.phone);
        const email = p && !p.show_email ? null : r.email;
        return (
          <div key={r.id} className={`card person ${r.has_account ? '' : 'not-on-app'}`}>
            <Avatar p={p ?? ({ full_name: name } as Profile)} size={48} />
            <div className="grow">
              <div className="name-row">
                <b>{name}</b>
                {r.office && <span className="office-badge">{r.office}</span>}
              </div>
              <div className="muted small">
                {p?.road_name && <>“{p.road_name}” · </>}
                {[r.category, r.city].filter(Boolean).join(' · ')}
                {!r.has_account && <span className="not-yet"> · not on the app yet</span>}
              </div>
              <Contacts phone={phone} email={email} />
            </div>
          </div>
        );
      })}
      {rows && !list.length && <p className="muted">No matches.</p>}
    </div>
  );
}

// ───────── Officer roster manager (full rows incl. addresses) + invites ─────────
export function RosterManager() {
  const { members } = useClub();
  const [rows, setRows] = useState<RosterRow[] | null>(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'active' | 'inactive'>('active');
  const [editing, setEditing] = useState<Partial<RosterRow> | null>(null);
  const [templates, setTemplates] = useState(false);
  const load = () => api.listRoster().then(setRows);
  useEffect(() => { load(); }, []);

  const status = (r: RosterRow) => {
    const p = r.profile_id ? members.get(r.profile_id) : undefined;
    if (p?.joined_at) return { label: 'On the app', cls: 'ok' };
    if (r.invited_at) return { label: `Invited ${timeAgo(r.invited_at)}`, cls: 'warn' };
    return { label: 'Not invited', cls: '' };
  };
  const list = useMemo(() => (rows ?? [])
    .filter((r) => (show === 'active' ? r.active : !r.active))
    .filter((r) => `${r.first_name} ${r.last_name} ${r.email ?? ''} ${r.office ?? ''}`.toLowerCase().includes(q.toLowerCase())),
  [rows, q, show]);
  const counts = useMemo(() => {
    const a = (rows ?? []).filter((r) => r.active);
    return { total: a.length, onApp: a.filter((r) => status(r).cls === 'ok').length, invited: a.filter((r) => status(r).cls === 'warn').length };
  }, [rows, members]);  // eslint-disable-line

  return (
    <div className="screen">
      <button className="card tmpl-cta" onClick={() => setTemplates(true)}>
        <IMail width={24} height={24} />
        <span><b>Invite templates</b>
        <span className="muted small block">Ready-made messages for members and potential members, plus a QR code</span></span>
      </button>
      <div className="stats">
        <div><b>{counts.total}</b><span>Members</span></div>
        <div><b>{counts.onApp}</b><span>On the app</span></div>
        <div><b>{counts.invited}</b><span>Invited</span></div>
      </div>
      <div className="row gap">
        <div className="seg">
          <button className={show === 'active' ? 'on' : ''} onClick={() => setShow('active')}>Active</button>
          <button className={show === 'inactive' ? 'on' : ''} onClick={() => setShow('inactive')}>Inactive</button>
        </div>
      </div>
      <div className="search-wrap">
        <ISearch width={18} height={18} />
        <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the roster…" />
      </div>
      {list.map((r) => {
        const s = status(r);
        return (
          <button key={r.id} className="card roster-row" onClick={() => setEditing(r)}>
            <div className="grow">
              <div className="name-row">
                <b>{r.first_name} {r.last_name}</b>
                {r.office && <span className="office-badge">{r.office}</span>}
              </div>
              <div className="muted small">{[r.email, r.phone].filter(Boolean).join(' · ') || 'No contact info'}</div>
            </div>
            <span className={`status-chip ${s.cls}`}>{s.label}</span>
          </button>
        );
      })}
      {rows && !list.length && <p className="muted">Nobody here.</p>}
      <TopAction>
        <button className="top-btn" onClick={() => setEditing({ active: true })}><IPlus width={18} height={18} /> Member</button>
      </TopAction>
      {templates && <InviteTemplates onClose={() => setTemplates(false)} />}
      {editing && (
        <RosterEditor
          initial={editing}
          key={editing.id ?? 'new'}
          roster={rows ?? []}
          linkedIds={new Set((rows ?? []).map((r) => r.profile_id).filter((x): x is string => !!x))}
          onClose={() => setEditing(null)}
          onSaved={(row) => { setEditing(row); load(); }}
        />
      )}
    </div>
  );
}

function RosterEditor({ initial, roster, linkedIds, onClose, onSaved }: {
  initial: Partial<RosterRow>; roster: RosterRow[]; linkedIds: Set<string>; onClose(): void; onSaved(row: RosterRow): void;
}) {
  const { members, reloadMembers, toast } = useClub();
  const { busy, run } = useAction();
  const [f, setF] = useState<Partial<RosterRow>>({ ...initial });
  const [emailFailed, setEmailFailed] = useState(false);
  // Offices come from More → Officer seats, so a seat added there can be given to someone here.
  const [offices, setOffices] = useState<string[]>(OFFICES);
  useEffect(() => {
    api.listSeats().then((seats) => { if (seats.length) setOffices([...new Set(seats.map((x) => x.title))]); }).catch(() => {});
  }, []);
  const isNew = !initial.id;
  const set = (k: keyof RosterRow, v: string | boolean | null) => setF({ ...f, [k]: v === '' ? null : v });
  const linked = initial.profile_id ? members.get(initial.profile_id) : undefined;
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);

  async function save(): Promise<RosterRow> {
    const id = f.id ?? initial.id;
    if (!id) {
      // New member: catch someone who's already on the roster (same name, or same name + email).
      const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();
      const twin = roster.find((r) => norm(r.first_name) === norm(f.first_name) && norm(r.last_name) === norm(f.last_name));
      if (twin && !confirm(`${twin.first_name} ${twin.last_name} is already on the roster${twin.active ? '' : ' (inactive)'}${twin.email ? ` (${twin.email})` : ''}. Add them again anyway?`)) {
        throw new Error('Not added. Open their existing entry in the roster instead.');
      }
    }
    if (!f.first_name?.trim() || !f.last_name?.trim()) throw new Error('First and last name are required');
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) throw new Error('That email doesn’t look right');
    const saved = await api.saveRoster({ ...f, id, first_name: f.first_name!.trim(), last_name: f.last_name!.trim() });
    setF(saved);   // from now on this editor updates that row instead of inserting a new one
    // Keep the app account in step with the roster.
    if (linked) {
      if (!saved.active && linked.status === 'active') await api.updateMember(linked.id, { status: 'inactive', role: 'member' });
      if (saved.active && linked.status === 'inactive') await api.updateMember(linked.id, { status: 'active' });
      if (saved.active && saved.office && linked.role !== 'officer') await api.updateMember(linked.id, { role: 'officer' });
      await reloadMembers();
    }
    return saved;
  }

  /** Save first (new members must exist before an invite), then run the invite. */
  async function withSaved(fn: (row: RosterRow) => Promise<void>) {
    const row = dirty || isNew ? await save() : (initial as RosterRow);
    await fn(row);
    onSaved({ ...row, invited_at: new Date().toISOString() });
  }

  const textInvite = () => run(() => withSaved(async (row) => {
    await api.markInvited(row.id);
    window.location.href = smsInviteHref(row.phone);
  }));
  const shareInvite = () => run(() => withSaved(async (row) => {
    await navigator.share({ title: 'RKMN8 app', text: INVITE_TEXT });
    await api.markInvited(row.id);
  }));
  const emailInvite = () => run(() => withSaved(async (row) => {
    try {
      const mode = await api.emailInvite(row.id);
      setEmailFailed(false);
      toast(mode === 'already_member' ? 'Already on the app. No email sent.' : mode === 'code' ? 'Sign-in code emailed' : 'Invite emailed');
    } catch (e) {
      setEmailFailed(true);
      throw e;
    }
  }));

  const joined = !!linked?.joined_at;
  // App accounts not tied to anyone on the roster (e.g. signed in with a different email than the roster has)
  const unlinkedAccounts = [...members.values()]
    .filter((m) => m.joined_at && m.status !== 'inactive' && !linkedIds.has(m.id) && m.email !== 'mn8@redknightsmc.com')
    .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
  const [pick, setPick] = useState('');
  const link = (profileId: string | null) => run(async () => {
    await api.linkRoster(initial.id!, profileId);
    await reloadMembers();
    onSaved({ ...(initial as RosterRow), ...f, profile_id: profileId } as RosterRow);
  }, profileId ? 'Linked. They now show as on the app.' : 'Unlinked');
  return (
    <Sheet title={isNew ? 'Add member' : `${initial.first_name} ${initial.last_name}`} onClose={onClose}>
      {!isNew && (
        <div className="invite-box">
          <div className="eyebrow">{joined ? 'On the app' : initial.invited_at ? `Invited ${timeAgo(initial.invited_at)}` : 'Invite to the app'}</div>
          {linked && (
            <p className="muted small">
              Signed in as <b>{linked.email}</b>
              {f.email && linked.email !== f.email.toLowerCase() && <> (roster email differs)</>}
              {' · '}<button className="link danger-text" disabled={busy}
                onClick={() => confirm('Unlink this app account from the roster entry?') && link(null)}>Unlink</button>
            </p>
          )}
          {!linked && f.active && unlinkedAccounts.length > 0 && (
            <div className="link-box">
              <span className="small">Already on the app with a different email? Link their account:</span>
              <div className="row gap">
                <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="App account">
                  <option value="">Choose an app account…</option>
                  {unlinkedAccounts.map((m) => (
                    <option key={m.id} value={m.id}>{m.full_name || '(no name)'} · {m.email}</option>
                  ))}
                </select>
                <button className="btn small" disabled={busy || !pick} onClick={() => link(pick)}>Link</button>
              </div>
            </div>
          )}
          {!joined && f.active && (
            <>
              <div className="btn-row">
                <button className="btn" disabled={busy || !f.phone} onClick={textInvite}><IText width={18} height={18} /> Text invite</button>
                <button className="btn" disabled={busy || !f.email} onClick={emailInvite}><IMail width={18} height={18} /> Email invite</button>
              </div>
              {'share' in navigator && (
                <button className="link" disabled={busy} onClick={shareInvite}>Share the invite another way…</button>
              )}
              {emailFailed && f.email && (
                <a className="btn ghost small" href={mailtoInviteHref(f.email)} onClick={() => api.markInvited(initial.id!)}>
                  Send from my own email app instead
                </a>
              )}
              <p className="muted small">
                Text opens your Messages app with the invite filled in. Email comes from the club address with a 6-digit code.
                Anyone on the roster is approved automatically when they sign in.
              </p>
            </>
          )}
        </div>
      )}
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(async () => onSaved(await save()), isNew ? 'Added. Now send an invite.' : 'Saved'); }}>
        <div className="two">
          <label>First name<input value={f.first_name ?? ''} onChange={(e) => set('first_name', e.target.value)} autoFocus={isNew} /></label>
          <label>Last name<input value={f.last_name ?? ''} onChange={(e) => set('last_name', e.target.value)} /></label>
        </div>
        <label>Email<input type="email" inputMode="email" value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} /></label>
        <label>Mobile<input type="tel" value={f.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></label>
        <div className="two">
          <label>Office
            <select value={f.office ?? ''} onChange={(e) => set('office', e.target.value)}>
              <option value="">— None —</option>
              {offices.map((o) => <option key={o}>{o}</option>)}
              {f.office && !offices.includes(f.office) && <option>{f.office}</option>}
            </select>
          </label>
          <label>Category
            <select value={f.category ?? ''} onChange={(e) => set('category', e.target.value)}>
              <option value="">—</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              {f.category && !CATEGORIES.includes(f.category) && <option>{f.category}</option>}
            </select>
          </label>
        </div>
        <label>Address<input value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></label>
        <div className="three">
          <label>City<input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></label>
          <label>State<input value={f.state ?? ''} onChange={(e) => set('state', e.target.value)} maxLength={2} /></label>
          <label>Zip<input inputMode="numeric" value={f.zip ?? ''} onChange={(e) => set('zip', e.target.value)} /></label>
        </div>
        <label>Member since<input type="date" value={f.member_since ?? ''} onChange={(e) => set('member_since', e.target.value)} /></label>
        <p className="muted small">Addresses are visible to officers only.</p>
        <button className="btn" disabled={busy}>{isNew ? 'Add to roster' : 'Save'}</button>
        {!isNew && (
          <button type="button" className={`btn ${f.active ? 'danger' : 'ghost'}`} disabled={busy}
            onClick={() => {
              const next = !f.active;
              if (!next && !confirm(`Mark ${f.first_name} inactive? They'll leave the directory${linked ? ' and lose app access' : ''}.`)) return;
              const row = { ...f, active: next };
              setF(row);
              run(async () => {
                const saved = await api.saveRoster({ ...row, first_name: row.first_name!, last_name: row.last_name! });
                if (linked) {
                  await api.updateMember(linked.id, next ? { status: 'active' } : { status: 'inactive', role: 'member' });
                  await reloadMembers();
                }
                onSaved(saved);
              }, next ? 'Reactivated' : 'Marked inactive');
            }}>
            {f.active ? 'Deactivate member' : 'Reactivate member'}
          </button>
        )}
      </form>
    </Sheet>
  );
}
