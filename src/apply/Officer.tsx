import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { displayName, Sheet, TopAction, useAction, useClub } from '../club';
import { APP_URL } from '../config';
import { IChevron, ICopy, IPlus, IText } from '../icons';
import { INVITE_TEXT } from '../screens/Roster';
import { timeAgo } from '../util';
import { applicationFileName, buildApplicationPdf } from './pdf';
import {
  DEFAULT_INVITE_SMS, duesFor, money, visible, type AppConfig, type Application, type FieldType, type FormField, type Prospect, type ProspectStatus,
} from './types';

const digits = (p: string | null | undefined) => (p ?? '').replace(/[^\d+]/g, '');
export const applyLink = (p: Prospect) => `${APP_URL}/apply/${p.token}`;
const smsHref = (p: Prospect, cfg: AppConfig | null) => {
  const msg = (cfg?.invite_sms || DEFAULT_INVITE_SMS).replace('{first}', p.first_name || 'there').replace('{link}', applyLink(p));
  return `sms:${digits(p.phone)}?&body=${encodeURIComponent(msg)}`;
};

// ───────── Invite a prospect (every member: send the link, nothing else) ─────────
export function InviteProspect({ onDone }: { onDone(): void }) {
  const [f, setF] = useState({ first_name: '', last_name: '', phone: '', email: '' });
  const { busy, run } = useAction();
  return (
    <div className="screen">
      <p className="muted intro">Text someone the chapter's membership application. They read about the chapter, then fill out and sign it on their phone. Officers take it from there.</p>
      <form className="form card" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          if (!f.first_name.trim()) throw new Error('Add their first name');
          if (digits(f.phone).length < 10) throw new Error('Add their mobile number to text the link');
          const r = await api.inviteProspect({ first_name: f.first_name.trim(), last_name: f.last_name.trim(), phone: f.phone.trim(), email: f.email.trim() || null });
          const msg = (r.invite_sms || DEFAULT_INVITE_SMS).replace('{first}', f.first_name.trim()).replace('{link}', `${APP_URL}/apply/${r.token}`);
          window.location.href = `sms:${digits(f.phone)}?&body=${encodeURIComponent(msg)}`;
          onDone();
        });
      }}>
        <div className="two">
          <label>First name<input value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} autoFocus /></label>
          <label>Last name<input value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} /></label>
        </div>
        <label>Mobile<input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label>Email <span className="muted">(optional)</span><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <p className="muted small">Your Messages app opens with the link filled in. The link works for 60 days.</p>
        <button className="btn" disabled={busy}><IText width={18} height={18} /> Text the application</button>
      </form>
    </div>
  );
}

const STATUS: Record<ProspectStatus, { label: string; cls: string }> = {
  submitted: { label: 'Ready for review', cls: 'warn' },
  invited: { label: 'Invited', cls: '' },
  accepted: { label: 'Accepted', cls: 'ok' },
  rejected: { label: 'Not accepted', cls: '' },
  withdrawn: { label: 'Withdrawn', cls: '' },
};

/** The decider's office for the PDF ("President", "Treasurer"). */
async function myOffice(meId: string) {
  const seats = await api.listSeats();
  return seats.find((s) => s.profile_id === meId && ['President', 'Treasurer'].includes(s.title))?.title ?? '';
}

// ───────── Applications list ─────────
export function Applications({ go }: { go(p: string): void }) {
  const [list, setList] = useState<Prospect[] | null>(null);
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [open, setOpen] = useState<Prospect | null>(null);
  const [adding, setAdding] = useState(false);
  const load = () => api.listProspects().then(setList);
  useEffect(() => {
    load();
    api.getAppSettings().then(setCfg).catch(() => {});
    api.canManageApplications().then(setCanManage).catch(() => {});
  }, []);

  const groups: ProspectStatus[] = ['submitted', 'invited', 'accepted', 'rejected', 'withdrawn'];
  return (
    <div className="screen">
      <TopAction>
        <button className="top-btn" onClick={() => setAdding(true)}><IPlus width={18} height={18} /> Prospect</button>
      </TopAction>
      <p className="muted intro">
        Text a prospect their own link. They read about the chapter, then fill out and sign the application on their phone.
        {canManage ? ' You can accept or reject submitted applications.' : ' The President or Treasurer accepts or rejects them.'}
      </p>
      {canManage && (
        <button className="card tmpl-cta" onClick={() => go('app-settings')}>
          <IStarish />
          <span><b>Application setup</b><span className="muted small block">Dues, fees, introduction and form fields</span></span>
          <span className="chev"><IChevron /></span>
        </button>
      )}
      {groups.map((g) => {
        const items = (list ?? []).filter((p) => p.status === g);
        if (!items.length) return null;
        return (
          <div key={g}>
            <h3 className="section-title">{STATUS[g].label} ({items.length})</h3>
            {items.map((p) => (
              <button key={p.id} className="card roster-row" onClick={() => setOpen(p)}>
                <div className="grow">
                  <b>{[p.first_name, p.last_name].filter(Boolean).join(' ') || 'Unnamed prospect'}</b>
                  <div className="muted small">
                    {p.status === 'invited' ? `Invited ${timeAgo(p.invited_at)}` : p.submitted_at ? `Applied ${timeAgo(p.submitted_at)}` : ''}
                    {p.membership_type && ` · ${p.membership_type}`}
                  </div>
                </div>
                <span className={`status-chip ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
              </button>
            ))}
          </div>
        );
      })}
      {list && !list.length && <p className="muted">No prospects yet. Tap <b>+ Prospect</b> to text someone the application.</p>}
      {adding && <AddProspect cfg={cfg} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {open && (
        <ProspectSheet p={open} cfg={cfg} canManage={canManage} onClose={() => setOpen(null)}
          onChanged={async () => { const fresh = await api.listProspects(); setList(fresh); setOpen(fresh.find((x) => x.id === open.id) ?? null); }} />
      )}
    </div>
  );
}

const IStarish = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="M4 6h16M4 12h10M4 18h7M17 15l2 2 3-4" /></svg>;

function AddProspect({ cfg, onClose, onDone }: { cfg: AppConfig | null; onClose(): void; onDone(): void }) {
  const [f, setF] = useState({ first_name: '', last_name: '', phone: '', email: '' });
  const { busy, run } = useAction();
  return (
    <Sheet title="New prospect" onClose={onClose}>
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          if (!f.first_name.trim()) throw new Error('Add their first name');
          if (digits(f.phone).length < 10) throw new Error('Add their mobile number to text the link');
          const p = await api.addProspect({ first_name: f.first_name.trim(), last_name: f.last_name.trim(), phone: f.phone.trim(), email: f.email.trim() || null });
          window.location.href = smsHref(p, cfg);
          onDone();
        });
      }}>
        <div className="two">
          <label>First name<input value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} autoFocus /></label>
          <label>Last name<input value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} /></label>
        </div>
        <label>Mobile<input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label>Email <span className="muted">(optional)</span><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <p className="muted small">Their name and number are filled in on the application for them. The link works for 60 days.</p>
        <button className="btn" disabled={busy}><IText width={18} height={18} /> Save &amp; text application</button>
      </form>
    </Sheet>
  );
}

function ProspectSheet({ p, cfg, canManage, onClose, onChanged }: {
  p: Prospect; cfg: AppConfig | null; canManage: boolean; onClose(): void; onChanged(): Promise<void>;
}) {
  const { me, members, toast } = useClub();
  const { busy, run } = useAction();
  const [app, setApp] = useState<Application | null | undefined>(undefined);
  const [hasPdf, setHasPdf] = useState<boolean | null>(null);
  const [type, setType] = useState(p.membership_type ?? '');
  const [note, setNote] = useState('');
  const [edit, setEdit] = useState({ first_name: p.first_name, last_name: p.last_name, phone: p.phone ?? '', email: p.email ?? '' });
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Prospect';

  useEffect(() => {
    if (p.status !== 'invited' && p.status !== 'withdrawn') api.getApplication(p.id).then(setApp); else setApp(null);
    if (p.status === 'accepted') api.listDocs('officers').then((d) => setHasPdf(d.some((x) => x.prospect_id === p.id))).catch(() => setHasPdf(null));
  }, [p.id, p.status]);

  const deciderFor = async () => {
    const by = p.decided_by ? members.get(p.decided_by) : me;
    return { by: by?.full_name || by?.email || 'an officer', office: by ? await myOffice(by.id) : '' };
  };
  async function savePdf(prospect: Prospect, a: Application) {
    const blob = await buildApplicationPdf(prospect, a, await deciderFor());
    const { file, title } = applicationFileName(prospect, a);
    await api.uploadDoc(title, blob, { audience: 'officers', fileName: file, prospectId: prospect.id });
    setHasPdf(true);
  }
  async function openPdf() {
    const blob = await buildApplicationPdf(p, app!, p.decided_at ? await deciderFor() : null);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = applicationFileName(p, app!).file; a.target = '_blank'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const decide = (d: 'accepted' | 'rejected') => run(async () => {
    if (d === 'accepted' && !type) throw new Error('Choose the membership type');
    if (!confirm(d === 'accepted' ? `Accept ${name} as ${type}? They'll be added to the roster.` : `Reject ${name}'s application?`)) return;
    await api.decideApplication(p.id, d, type || null, note);
    if (d === 'accepted') {
      const fresh = (await api.listProspects()).find((x) => x.id === p.id)!;
      try { await savePdf(fresh, app!); toast('Accepted. PDF saved to Officer documents.'); }
      catch { toast('Accepted. The PDF didn’t save; use “Save PDF to Documents”.'); }
    } else toast('Marked not accepted');
    await onChanged();
  });

  return (
    <Sheet title={name} onClose={onClose}>
      <div className="eyebrow" style={{ marginBottom: 10 }}>{STATUS[p.status].label}</div>

      {p.status === 'invited' && (
        <div className="stack">
          <a className="btn" href={smsHref(p, cfg)} onClick={() => api.updateProspect(p.id, { invited_at: new Date().toISOString() })}>
            <IText width={18} height={18} /> Text the application link
          </a>
          <button className="btn ghost" onClick={() => navigator.clipboard.writeText(applyLink(p)).then(() => toast('Link copied'))}>
            <ICopy width={18} height={18} /> Copy link
          </button>
          <a className="link" href={applyLink(p)} target="_blank" rel="noreferrer">Open their application page ↗</a>
          <form className="form card" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.updateProspect(p.id, { ...edit, phone: edit.phone || null, email: edit.email.trim().toLowerCase() || null }); await onChanged(); }, 'Saved'); }}>
            <div className="two">
              <label>First name<input value={edit.first_name} onChange={(e) => setEdit({ ...edit, first_name: e.target.value })} /></label>
              <label>Last name<input value={edit.last_name} onChange={(e) => setEdit({ ...edit, last_name: e.target.value })} /></label>
            </div>
            <label>Mobile<input type="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></label>
            <label>Email<input type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></label>
            <button className="btn ghost small" disabled={busy}>Save details</button>
          </form>
          <p className="muted small">Invited {timeAgo(p.invited_at)}. Texting again extends the link another 60 days.</p>
          <button className="btn danger small" disabled={busy}
            onClick={() => confirm('Withdraw this invitation? The link will stop working.') && run(async () => { await api.updateProspect(p.id, { status: 'withdrawn' }); await onChanged(); }, 'Withdrawn')}>
            Withdraw invitation
          </button>
        </div>
      )}

      {app === undefined && p.status !== 'invited' && <p className="muted">Loading…</p>}
      {app && (
        <>
          {p.status === 'submitted' && canManage && (
            <div className="invite-box">
              <div className="eyebrow">Membership committee</div>
              <label>Membership type
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="">Choose…</option>
                  {['Charter', 'Active', 'Associate', 'FD Associate', 'Social', 'Honorary'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label>Note <span className="muted">(optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <div className="btn-row">
                <button className="btn" disabled={busy} onClick={() => decide('accepted')}>Accept</button>
                <button className="btn danger" disabled={busy} onClick={() => decide('rejected')}>Reject</button>
              </div>
              <p className="muted small">Accepting adds them to the roster, so they’re approved automatically when they join the app, and saves the signed PDF to Officer documents.</p>
            </div>
          )}
          {p.status === 'submitted' && !canManage && <p className="notice">The President or Treasurer will accept or reject this application.</p>}
          {p.status === 'accepted' && (
            <div className="invite-box">
              <div className="eyebrow">Accepted {p.decided_at && timeAgo(p.decided_at)}{p.decided_by && ` by ${displayName(members.get(p.decided_by))}`}</div>
              <div className="btn-row">
                {p.phone && <a className="btn" href={`sms:${digits(p.phone)}?&body=${encodeURIComponent(`Welcome to the Red Knights MN Chapter 8! ${INVITE_TEXT}`)}`}><IText width={18} height={18} /> Text app invite</a>}
                {hasPdf === false && <button className="btn ghost" disabled={busy} onClick={() => run(() => savePdf(p, app), 'PDF saved to Officer documents')}>Save PDF to Documents</button>}
              </div>
              {hasPdf && <p className="muted small">The signed application PDF is in Officer documents.</p>}
            </div>
          )}
          <button className="btn ghost small" disabled={busy} onClick={() => run(openPdf)} style={{ margin: '10px 0' }}>Download PDF</button>
          <ApplicationView app={app} />
        </>
      )}
    </Sheet>
  );
}

function ApplicationView({ app }: { app: Application }) {
  const cfg = app.form_snapshot.config;
  const d = duesFor(cfg, app.answers);
  return (
    <div className="app-view">
      {d.total != null && (
        <div className="app-dues">
          First-year dues: <b>{money(d.total)}</b>
          {d.social > 0 && <span className="muted"> ({money(Number(d.base))} + {money(d.social)} social member)</span>}
        </div>
      )}
      {cfg.sections.map((s) => {
        const fields = s.fields.filter((f) => visible(f, app.answers) && app.answers[f.key]);
        if (!fields.length) return null;
        return (
          <div key={s.id} className="app-section">
            <h4>{s.title}</h4>
            {fields.map((f) => (
              <div key={f.key} className="app-row"><span>{f.label}</span><b>{app.answers[f.key]}</b></div>
            ))}
          </div>
        );
      })}
      <div className="app-section">
        <h4>Signature</h4>
        <img className="app-sig" src={app.signature_url} alt={`Signature of ${app.signed_name}`} />
        <p className="small">Signed by <b>{app.signed_name}</b> on {new Date(app.signed_at).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}</p>
      </div>
    </div>
  );
}

// ───────── Application setup (President & Treasurer) ─────────
const LOCKED = new Set(['membership_type', 'first_name', 'last_name', 'email', 'cell_phone']);
const NEW_TYPES: { v: FieldType; l: string }[] = [
  { v: 'text', l: 'Short answer' }, { v: 'textarea', l: 'Long answer' }, { v: 'yesno', l: 'Yes / No' },
  { v: 'select', l: 'Multiple choice' }, { v: 'date', l: 'Date' }, { v: 'number', l: 'Number' },
];

export function ApplicationSettings() {
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [canManage, setCanManage] = useState<boolean | null>(null);
  const [seatTitles, setSeatTitles] = useState<string[]>([]);
  const { busy, run } = useAction();
  useEffect(() => {
    api.getAppSettings().then((c) => setCfg({ ...c, invite_sms: c.invite_sms || DEFAULT_INVITE_SMS }));
    api.canManageApplications().then(setCanManage);
    api.listSeats().then((s) => setSeatTitles([...new Set(s.map((x) => x.title))]));
  }, []);
  const ro = canManage === false;
  const set = <K extends keyof AppConfig>(k: K, v: AppConfig[K]) => setCfg((c) => (c ? { ...c, [k]: v } : c));
  const setField = (si: number, fi: number, patch: Partial<FormField>) => setCfg((c) => {
    if (!c) return c;
    const sections = c.sections.map((s, i) => i !== si ? s : { ...s, fields: s.fields.map((f, j) => (j === fi ? { ...f, ...patch } : f)) });
    return { ...c, sections };
  });
  const money_ = (v: string) => (v.trim() === '' ? null : Math.max(0, Number(v.replace(/[^\d.]/g, '')) || 0));
  const fieldCount = useMemo(() => cfg?.sections.reduce((n, s) => n + s.fields.filter((f) => f.enabled).length, 0) ?? 0, [cfg]);

  if (!cfg) return <div className="screen"><p className="muted">Loading…</p></div>;
  return (
    <div className="screen">
      {ro && <p className="notice">Only the President or Treasurer can change these. You can look.</p>}
      <fieldset className="card form" disabled={ro}>
        <legend className="eyebrow">Introduction</legend>
        <label>Headline<input value={cfg.intro_title} onChange={(e) => set('intro_title', e.target.value)} /></label>
        <label>Motto<input value={cfg.motto} onChange={(e) => set('motto', e.target.value)} /></label>
        <label>About the club<textarea rows={8} value={cfg.intro} onChange={(e) => set('intro', e.target.value)} /></label>
        <label>Patch policy<textarea rows={3} value={cfg.patch_policy} onChange={(e) => set('patch_policy', e.target.value)} /></label>
      </fieldset>

      <fieldset className="card form" disabled={ro}>
        <legend className="eyebrow">Dues &amp; fees</legend>
        <div className="two">
          <label>First-year dues ($)<input inputMode="decimal" value={cfg.dues_first_year ?? ''} onChange={(e) => set('dues_first_year', money_(e.target.value))} /></label>
          <label>Make checks payable to<input value={cfg.payable_to} onChange={(e) => set('payable_to', e.target.value)} /></label>
        </div>
        <label>Social member adds ($, first year)<input inputMode="decimal" placeholder="none" value={cfg.social_member_dues ?? ''} onChange={(e) => set('social_member_dues', money_(e.target.value))} /></label>
        <label>Dues details<textarea rows={3} value={cfg.dues_text} onChange={(e) => set('dues_text', e.target.value)} /></label>
        <div className="two">
          <label>Active/Associate app fee ($)<input inputMode="decimal" placeholder="none" value={cfg.application_fee_active ?? ''} onChange={(e) => set('application_fee_active', money_(e.target.value))} /></label>
          <label>Social app fee ($)<input inputMode="decimal" placeholder="none" value={cfg.application_fee_social ?? ''} onChange={(e) => set('application_fee_social', money_(e.target.value))} /></label>
        </div>
        <label>How to pay<textarea rows={2} value={cfg.payment_note} onChange={(e) => set('payment_note', e.target.value)} /></label>
      </fieldset>

      <fieldset className="card form" disabled={ro}>
        <legend className="eyebrow">Contacts shown to prospects</legend>
        <div className="chips wrap">
          {seatTitles.map((t) => {
            const on = cfg.contact_titles.includes(t);
            return <button type="button" key={t} className={`chip ${on ? '' : 'off'}`}
              onClick={() => set('contact_titles', on ? cfg.contact_titles.filter((x) => x !== t) : [...cfg.contact_titles, t])}>{t}</button>;
          })}
        </div>
        <p className="muted small">Names and numbers come from the officer seats, so they update automatically after elections.</p>
        <label>Text message sent with the link
          <textarea rows={3} value={cfg.invite_sms} onChange={(e) => set('invite_sms', e.target.value)} />
        </label>
        <p className="muted small"><b>{'{first}'}</b> becomes their first name and <b>{'{link}'}</b> their personal link.</p>
        <label>Signature agreement<textarea rows={4} value={cfg.acknowledgement} onChange={(e) => set('acknowledgement', e.target.value)} /></label>
        {cfg.links.map((l, i) => (
          <div key={i} className="seat-row">
            <input value={l.label} aria-label="Link name" onChange={(e) => set('links', cfg.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input value={l.url} aria-label="Link address" onChange={(e) => set('links', cfg.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            <button type="button" className="icon-btn" aria-label="Remove link" onClick={() => set('links', cfg.links.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="link" onClick={() => set('links', [...cfg.links, { label: 'New link', url: 'https://' }])}>+ Add a link (bylaws, SOGs…)</button>
      </fieldset>

      <fieldset className="card form" disabled={ro}>
        <legend className="eyebrow">Membership types</legend>
        {cfg.membership_types.map((t, i) => (
          <div key={t.name} className="mt-row">
            <label className="check"><input type="checkbox" checked={t.enabled}
              onChange={(e) => set('membership_types', cfg.membership_types.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} /> <b>{t.name}</b></label>
            <textarea rows={3} value={t.description}
              onChange={(e) => set('membership_types', cfg.membership_types.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
          </div>
        ))}
      </fieldset>

      <fieldset className="card form" disabled={ro}>
        <legend className="eyebrow">Form fields ({fieldCount} shown)</legend>
        <p className="muted small">Turn questions on or off, make them required, rename them, or add your own. Name, email, cell phone and membership type are always required.</p>
        {cfg.sections.map((s, si) => (
          <div key={s.id} className="fs-section">
            <input className="fs-title" value={s.title} aria-label="Section title"
              onChange={(e) => setCfg({ ...cfg, sections: cfg.sections.map((x, j) => (j === si ? { ...x, title: e.target.value } : x)) })} />
            {s.fields.map((f, fi) => (
              <div key={f.key} className={`fs-field ${f.enabled ? '' : 'off'}`}>
                <input value={f.label} aria-label="Question" onChange={(e) => setField(si, fi, { label: e.target.value })} />
                <div className="fs-flags">
                  {LOCKED.has(f.key) ? <span className="muted small">Always on</span> : (
                    <>
                      <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => setField(si, fi, { enabled: e.target.checked })} /> Show</label>
                      <label className="check"><input type="checkbox" checked={f.required} disabled={!f.enabled} onChange={(e) => setField(si, fi, { required: e.target.checked })} /> Required</label>
                    </>
                  )}
                  {f.type === 'select' && (
                    <input className="fs-options" value={(f.options ?? []).join(', ')} placeholder="Choices, separated by commas"
                      onChange={(e) => setField(si, fi, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
                  )}
                  {f.custom && (
                    <button type="button" className="link danger-text"
                      onClick={() => setCfg({ ...cfg, sections: cfg.sections.map((x, j) => (j === si ? { ...x, fields: x.fields.filter((_, k) => k !== fi) } : x)) })}>Remove</button>
                  )}
                </div>
              </div>
            ))}
            <AddQuestion onAdd={(f) => setCfg({ ...cfg, sections: cfg.sections.map((x, j) => (j === si ? { ...x, fields: [...x.fields, f] } : x)) })} />
          </div>
        ))}
      </fieldset>

      {!ro && (
        <div className="save-bar">
          <a className="btn ghost" href="/apply/preview" target="_blank" rel="noreferrer">Preview</a>
          <button className="btn" disabled={busy} onClick={() => run(async () => {
            if (!cfg.membership_types.some((t) => t.enabled)) throw new Error('Turn on at least one membership type');
            await api.saveAppSettings(cfg);
          }, 'Saved. New applications use these settings.')}>Save changes</button>
        </div>
      )}
      <p className="muted small">Applications already submitted keep the version their applicant signed.</p>
    </div>
  );
}

function AddQuestion({ onAdd }: { onAdd(f: FormField): void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('text');
  const [options, setOptions] = useState('');
  if (!open) return <button type="button" className="link" onClick={() => setOpen(true)}>+ Add a question</button>;
  return (
    <div className="fs-add">
      <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Question" autoFocus />
      <select value={type} onChange={(e) => setType(e.target.value as FieldType)}>
        {NEW_TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
      </select>
      {type === 'select' && <input value={options} onChange={(e) => setOptions(e.target.value)} placeholder="Choices, separated by commas" />}
      <div className="row gap">
        <button type="button" className="btn small" onClick={() => {
          if (!label.trim()) return;
          onAdd({
            key: `custom_${Date.now().toString(36)}`, label: label.trim(), type, required: false, enabled: true, custom: true,
            ...(type === 'select' ? { options: options.split(',').map((x) => x.trim()).filter(Boolean) } : {}),
          });
          setLabel(''); setOptions(''); setOpen(false);
        }}>Add</button>
        <button type="button" className="link" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
