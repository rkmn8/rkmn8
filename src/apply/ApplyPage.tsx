import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { loadApplication, submitApplication } from './client';
import { SignaturePad, type SignaturePadHandle } from './SignaturePad';
import { duesFor, money, visible, type ApplyLoad, type FormField } from './types';

const digits = (p: string) => p.replace(/[^\d+]/g, '');
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/** Public page at /apply/<token>: introduction to the chapter + membership application with e-signature. */
export function ApplyPage({ token }: { token: string }) {
  const preview = token === 'preview';
  const [data, setData] = useState<ApplyLoad | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [signedName, setSignedName] = useState('');
  const [agree, setAgree] = useState(false);
  const [hasSig, setHasSig] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [done, setDone] = useState(false);
  const sig = useRef<SignaturePadHandle>(null);
  const formTop = useRef<HTMLDivElement>(null);
  const draftKey = `rkmn8-apply-${token}`;

  useEffect(() => {
    document.title = 'Join the Red Knights · MN Chapter 8';
    const loader = preview ? loadPreview() : loadApplication(token);
    loader.then((d) => {
      setData(d);
      // defaults → prefill from the invite → anything they already typed on this phone
      const base: Record<string, string> = {};
      d.config.sections.forEach((s) => s.fields.forEach((f) => { if (f.default) base[f.key] = f.default; }));
      for (const [k, v] of Object.entries(d.prefill)) if (v) base[k] = v;
      let saved: Record<string, string> = {};
      try { saved = JSON.parse(localStorage.getItem(draftKey) || '{}'); } catch { /* ignore */ }
      setAnswers({ ...base, ...saved });
    }).catch((e) => setLoadErr(e.message));
  }, [token]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (data && !done) localStorage.setItem(draftKey, JSON.stringify(answers));
  }, [answers]);  // eslint-disable-line react-hooks/exhaustive-deps

  const fields = useMemo(() => data?.config.sections.flatMap((s) => s.fields) ?? [], [data]);
  const set = (k: string, v: string) => {
    setAnswers((a) => ({ ...a, [k]: v }));
    if (err) setErr('');
    if (invalid.has(k)) { const n = new Set(invalid); n.delete(k); setInvalid(n); }
  };

  if (loadErr) return <ApplyShell><div className="apply-card center-text"><h2>Link not working</h2><p>{loadErr}</p></div></ApplyShell>;
  if (!data) return <ApplyShell><div className="apply-loading"><img src="/logo.png" alt="" /></div></ApplyShell>;
  const c = data.config;
  const types = c.membership_types.filter((t) => t.enabled);

  if (done || data.status !== 'invited') {
    return (
      <ApplyShell>
        <div className="apply-card center-text">
          <img className="apply-badge small" src="/logo.png" alt="" />
          <h2>{done ? 'Application received' : 'We have your application'}</h2>
          <p>Thank you{answers.first_name ? `, ${answers.first_name}` : ''}! The chapter officers will review your application and get in touch.</p>
          {c.dues_first_year != null && (
            <p className="muted">
              Your first-year dues are <b>{money(duesFor(c, answers).total!)}</b>
              {duesFor(c, answers).social > 0 && <> ({money(Number(c.dues_first_year))} + {money(duesFor(c, answers).social)} for your social member)</>}.
              {' '}Make checks payable to <b>{c.payable_to}</b>. {c.payment_note}
            </p>
          )}
          <Contacts data={data} />
        </div>
      </ApplyShell>
    );
  }
  if (data.expired) {
    return <ApplyShell><div className="apply-card center-text"><h2>This link has expired</h2><p>Ask the member who sent it for a new one.</p><Contacts data={data} /></div></ApplyShell>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const missing = fields.filter((f) => visible(f, answers) && f.required && !answers[f.key]?.trim());
    if (missing.length) {
      setInvalid(new Set(missing.map((f) => f.key)));
      setErr(`Please fill in: ${missing.map((f) => f.label).join(', ')}`);
      document.getElementById(`f-${missing[0]!.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const signature = sig.current?.toDataUrl();
    if (!agree) return setErr('Please check the box to accept the bylaws and SOGs.');
    if (!signedName.trim()) return setErr('Please type your full name.');
    if (!signature) return setErr('Please sign with your finger in the signature box.');
    if (preview) return setErr('Preview only: nothing was sent. Everything checks out.');
    setBusy(true);
    try {
      const clean: Record<string, string> = {};
      for (const f of fields) if (visible(f, answers) && answers[f.key]) clean[f.key] = answers[f.key]!;
      await submitApplication(token, { answers: clean, signed_name: signedName.trim(), signature, agree });
      localStorage.removeItem(draftKey);
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ApplyShell>
      {preview && <div className="apply-preview">Preview: this is what prospects see. Submitting is turned off.</div>}
      {/* ───── Introduction ───── */}
      <header className="apply-hero">
        <img className="apply-badge" src="/logo.png" alt="Red Knights Minnesota Chapter 8" />
        <div className="apply-motto">“{c.motto}”</div>
        <h1>{c.intro_title}</h1>
        <div className="apply-sub">{c.chapter_name}</div>
      </header>
      <section className="apply-card">
        {c.intro.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
        <button type="button" className="btn wide" onClick={() => formTop.current?.scrollIntoView({ behavior: 'smooth' })}>
          Start my application
        </button>
      </section>

      <section className="apply-card">
        <h2>Membership types</h2>
        {types.map((t) => (
          <div key={t.name} className="apply-type"><b>{t.name}</b><p>{t.description}</p></div>
        ))}
      </section>

      <section className="apply-card">
        <h2>Dues</h2>
        {c.dues_first_year != null && (
          <div className="apply-dues"><b>{money(c.dues_first_year)}</b><span>first year, includes your patches</span></div>
        )}
        {c.social_member_dues != null && (
          <p className="apply-addon">Adding a social member (spouse, partner or family): <b>+{money(Number(c.social_member_dues))}</b> first year</p>
        )}
        <p>{c.dues_text}</p>
        {(c.application_fee_active != null || c.application_fee_social != null) && (
          <ul className="apply-fees">
            {c.application_fee_active != null && <li>Active &amp; Associate application fee: <b>{money(c.application_fee_active)}</b></li>}
            {c.application_fee_social != null && <li>Social member application fee: <b>{money(c.application_fee_social)}</b></li>}
          </ul>
        )}
        <p>Make checks payable to <b>{c.payable_to}</b>. {c.payment_note}</p>
      </section>

      <section className="apply-card">
        <h2>Our patches</h2>
        <p>{c.patch_policy}</p>
        {c.links.length > 0 && (
          <div className="apply-links">
            {c.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label} ↗</a>)}
          </div>
        )}
      </section>

      <section className="apply-card">
        <h2>Questions?</h2>
        <Contacts data={data} />
      </section>

      {/* ───── Application ───── */}
      <div ref={formTop} />
      <form className="apply-form" onSubmit={submit} noValidate>
        <div className="apply-form-head">
          <h2>Membership application</h2>
          <p className="muted">Fields marked <span className="req">*</span> are required. Your answers are saved on this phone until you submit.</p>
        </div>
        {c.sections.map((s) => {
          const shown = s.fields.filter((f) => visible(f, answers));
          if (!shown.length) return null;
          return (
            <fieldset key={s.id} className="apply-card">
              <legend>{s.title}</legend>
              {shown.map((f) => (
                <Field key={f.key} f={f} value={answers[f.key] ?? ''} onChange={(v) => set(f.key, v)} invalid={invalid.has(f.key)}
                  types={types.map((t) => t.name)} />
              ))}
            </fieldset>
          );
        })}

        {c.dues_first_year != null && (() => {
          const d = duesFor(c, answers);
          return (
            <div className="apply-card dues-total" aria-live="polite">
              <div className="dues-line"><span>First-year dues</span><b>{money(Number(d.base))}</b></div>
              {d.social > 0 && <div className="dues-line"><span>Social member</span><b>+{money(d.social)}</b></div>}
              <div className="dues-line total"><span>Your total</span><b>{money(d.total!)}</b></div>
              <span className="muted small">Make checks payable to {c.payable_to}. Nothing is charged online.</span>
            </div>
          );
        })()}

        <fieldset className="apply-card">
          <legend>Sign</legend>
          <p className="apply-ack">{c.acknowledgement}</p>
          <label className="check big"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I agree</label>
          <label><span>Type your full name <span className="req">*</span></span>
            <input value={signedName} onChange={(e) => setSignedName(e.target.value)} autoComplete="name"
              placeholder={[answers.first_name, answers.last_name].filter(Boolean).join(' ') || 'Full name'} />
          </label>
          <div className="label-like">Signature <span className="req">*</span></div>
          <SignaturePad ref={sig} onChange={setHasSig} />
          <div className="apply-date">Date: <b>{today()}</b></div>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn wide" disabled={busy}>{busy ? 'Sending…' : 'Sign & submit application'}</button>
          {!hasSig && <p className="muted small center-text">Your signature, typed name and the date are recorded together when you submit.</p>}
        </fieldset>
      </form>
    </ApplyShell>
  );
}

function ApplyShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="apply">
      <div className="stripe-static" aria-hidden />
      <main className="apply-main">{children}</main>
      <footer className="apply-foot">Red Knights International Firefighters Motorcycle Club · Minnesota Chapter 8</footer>
    </div>
  );
}

function Contacts({ data }: { data: ApplyLoad }) {
  if (!data.contacts.length) return <p className="muted">Email <a href="mailto:mn8@redknightsmc.com">mn8@redknightsmc.com</a></p>;
  return (
    <div className="apply-contacts">
      {data.contacts.map((p) => (
        <div key={p.title + p.name} className="apply-contact">
          <div className="eyebrow">{p.title}</div>
          <b>{p.name}</b>
          <div className="contact">
            {p.phone && <a href={`tel:${digits(p.phone)}`}>Call</a>}
            {p.phone && <a href={`sms:${digits(p.phone)}`}>Text</a>}
            {p.email && <a href={`mailto:${p.email}`}>Email</a>}
          </div>
        </div>
      ))}
    </div>
  );
}

function Field({ f, value, onChange, invalid, types }: {
  f: FormField; value: string; onChange(v: string): void; invalid: boolean; types: string[];
}) {
  const id = `f-${f.key}`;
  const label = <span>{f.label}{f.required && <span className="req"> *</span>}</span>;
  const cls = invalid ? 'invalid' : '';
  if (f.type === 'yesno' || f.type === 'select' || f.type === 'membership') {
    const opts = f.type === 'yesno' ? ['Yes', 'No'] : f.type === 'membership' ? types : (f.options ?? []);
    return (
      <div className={`field ${cls}`} id={id}>
        <div className="label-like">{label}</div>
        <div className={`choice ${opts.length > 2 ? 'stack' : ''}`} role="radiogroup">
          {opts.map((o) => (
            <button type="button" key={o} role="radio" aria-checked={value === o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>
          ))}
        </div>
        {f.help && <span className="muted small">{f.help}</span>}
      </div>
    );
  }
  const common = {
    id, value, className: cls, placeholder: f.placeholder, maxLength: f.maxlength,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  const auto: Record<string, string> = {
    first_name: 'given-name', last_name: 'family-name', address: 'street-address', city: 'address-level2',
    state: 'address-level1', zip: 'postal-code', country: 'country-name', cell_phone: 'tel', email: 'email', dob: 'bday',
  };
  return (
    <label className="field">{label}
      {f.type === 'textarea'
        ? <textarea rows={4} {...common} />
        : <input {...common} type={f.type === 'number' ? 'text' : f.type} autoComplete={auto[f.key] ?? 'off'}
            inputMode={(f.type === 'number' ? 'numeric' : f.inputmode) as React.HTMLAttributes<HTMLInputElement>['inputMode']} />}
      {f.help && <span className="muted small">{f.help}</span>}
    </label>
  );
}

/** Officers previewing the current setup (signed in, no invite needed). */
async function loadPreview(): Promise<ApplyLoad> {
  const [config, seats, members] = await Promise.all([api.getAppSettings(), api.listSeats(), api.listMembers()]);
  const contacts = seats
    .filter((s) => s.profile_id && config.contact_titles.includes(s.title))
    .map((s) => { const p = members.find((m) => m.id === s.profile_id)!; return { title: s.title, name: p?.full_name ?? '', phone: p?.phone || null, email: p?.email || null }; });
  return { status: 'invited', expired: false, config, contacts, prefill: { first_name: 'Preview', last_name: 'Prospect' } };
}
