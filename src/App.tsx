import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { api } from './api';
import { ClubCtx, type Club } from './club';
import { ICalendar, IChat, IChevronL, IDispatch, IMore, IPhotos } from './icons';
import { refreshPush } from './push';
import { CalendarScreen } from './screens/Calendar';
import { FeedScreen, HeadlinesScreen } from './screens/Messages';
import { MoreScreen } from './screens/More';
import { PhotosScreen } from './screens/Photos';
import type { Profile } from './types';

type Tab = 'calendar' | 'headlines' | 'feed' | 'photos' | 'more';
const TABS: { id: Tab; label: string; title: string; Icon: typeof ICalendar }[] = [
  { id: 'calendar', label: 'Calendar', title: 'Ride Calendar', Icon: ICalendar },
  { id: 'headlines', label: 'Dispatch', title: 'Dispatch', Icon: IDispatch },
  { id: 'feed', label: 'Chat', title: 'Chat', Icon: IChat },
  { id: 'photos', label: 'Photos', title: 'Gallery', Icon: IPhotos },
  { id: 'more', label: 'More', title: 'Chapter 8', Icon: IMore },
];
const SUBTITLES: Record<string, string> = {
  officers: 'Officers', directory: 'Members', info: 'Club Information', docs: 'Officer Documents',
  applications: 'Applications', invite: 'Invite a Prospect', 'app-settings': 'Application Setup', profile: 'My Profile', members: 'Approvals',
  roster: 'Roster & Invites',
};

function parseHash() {
  const [tab, sub] = location.hash.replace(/^#/, '').split('/');
  return { tab: (TABS.some((t) => t.id === tab) ? tab : 'calendar') as Tab, sub: sub || null };
}

/** Smooth cross-fade between screens where the browser supports it. */
function transition(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) d.startViewTransition(() => flushSync(fn));
  else fn();
}

export function App() {
  const [phase, setPhase] = useState<'loading' | 'signedOut' | 'ready'>('loading');
  const [me, setMe] = useState<Profile | null>(null);
  const [members, setMembers] = useState<Map<string, Profile>>(new Map());
  const [route, setRoute] = useState(parseHash);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const reloadMe = useCallback(async () => setMe(await api.me()), []);
  const reloadMembers = useCallback(async () => {
    const list = await api.listMembers().catch(() => []);
    setMembers(new Map(list.map((m) => [m.id, m])));
  }, []);

  const boot = useCallback(async () => {
    const id = await api.currentUserId();
    if (!id) { setMe(null); setPhase('signedOut'); return; }
    const p = await api.me();
    setMe(p);
    if (p?.status === 'active') { await reloadMembers(); refreshPush(); }
    setPhase('ready');
  }, [reloadMembers]);

  useEffect(() => {
    boot();
    return api.onAuthChange(boot);
  }, [boot]);

  // Opening the app clears the red badge on the home-screen icon (the service worker counts pushes).
  useEffect(() => {
    const clear = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.clearAppBadge?.().catch(() => {});
      if ('caches' in window) caches.delete('rkmn8-badge').catch(() => {});
    };
    clear();
    document.addEventListener('visibilitychange', clear);
    return () => document.removeEventListener('visibilitychange', clear);
  }, []);

  // Phones keep the app open for days: refresh the member list whenever it comes back to the foreground.
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible' && me?.status === 'active') reloadMembers(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [me?.status, reloadMembers]);

  useEffect(() => {
    const on = () => transition(() => setRoute(parseHash()));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    navigator.vibrate?.(12);
    setTimeout(() => setToastMsg((cur) => (cur === m ? null : cur)), 2600);
  }, []);

  const club = useMemo<Club | null>(
    () => (me ? { me, isOfficer: me.role === 'officer' && me.status === 'active', members, reloadMe, reloadMembers, toast } : null),
    [me, members, reloadMe, reloadMembers, toast],
  );

  const go = (tab: Tab, sub?: string | null) => { location.hash = sub ? `${tab}/${sub}` : tab; };

  let body: ReactNode;
  if (phase === 'loading') body = <Splash />;
  else if (phase === 'signedOut' || !me) body = <SignIn />;
  else if (me.status !== 'active' || !me.full_name.trim())
    body = <ClubCtx.Provider value={club!}><Pending me={me} reload={boot} /></ClubCtx.Provider>;
  else {
    const t = TABS.find((x) => x.id === route.tab)!;
    const subTitle = route.tab === 'more' && route.sub ? SUBTITLES[route.sub] : null;
    body = (
      <ClubCtx.Provider value={club!}>
        <div className="app">
          <header className="topbar">
            {subTitle ? (
              <button className="back" onClick={() => history.back()} aria-label="Back"><IChevronL /></button>
            ) : (
              <img className="topbar-logo" src="/logo.png" alt="" />
            )}
            <div className="topbar-title">
              <span className="kicker">RKMN8</span>
              <h1>{subTitle ?? t.title}</h1>
            </div>
            {api.demo && <span className="demo-tag">Demo</span>}
            {/* Screens put their main officer action here (New dispatch / Event / Member) */}
            <div id="topbar-action" className="topbar-action" />
            <div className="stripe" aria-hidden />
          </header>
          <main className="content">
            {route.tab === 'calendar' && (
              <CalendarScreen openId={route.sub} onOpen={(id) => go('calendar', id)} />
            )}
            {route.tab === 'headlines' && <HeadlinesScreen />}
            {route.tab === 'feed' && <FeedScreen />}
            {route.tab === 'photos' && <PhotosScreen />}
            {route.tab === 'more' && <MoreScreen page={route.sub as never} go={(p) => go('more', p)} />}
          </main>
          <nav className="tabbar">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} className={route.tab === id ? 'on' : ''} onClick={() => go(id)} aria-current={route.tab === id}>
                <Icon />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
      </ClubCtx.Provider>
    );
  }

  return (
    <>
      {body}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </>
  );
}

function Splash() {
  return (
    <div className="splash">
      <img src="/logo.png" alt="Red Knights Minnesota Chapter 8" />
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [haveCode, setHaveCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (step === 'email') {
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid email');
        if (!haveCode) await api.sendCode(email);
        setStep('code');
      } else {
        await api.verifyCode(email, code);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="signin">
      <div className="signin-glow" aria-hidden />
      <img className="signin-badge" src="/logo.png" alt="Red Knights Minnesota Chapter 8" />
      <div className="signin-word">RKMN8</div>
      <p className="signin-sub">Red Knights MC · Minnesota Chapter 8</p>
      <form className="signin-form" onSubmit={submit}>
        {step === 'email' ? (
          <>
            <label>Email<input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus /></label>
            <button className="btn" disabled={busy}>
              {busy ? 'Sending…' : haveCode ? 'Next: enter my code' : 'Send my sign-in code'}
            </button>
            <button type="button" className="link" onClick={() => setHaveCode(!haveCode)}>
              {haveCode ? 'I need a new code' : 'Already have a code? (from an invite email)'}
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              {haveCode ? <>Enter the 6-digit code from your email to <b>{email}</b>.</> : <>We emailed a 6-digit code to <b>{email}</b>.</>}
              {api.demo && ' (Demo: type any 6 digits.)'}
            </p>
            <input className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="••••••" autoFocus aria-label="Sign-in code" />
            <button className="btn" disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Sign in'}</button>
            <button type="button" className="link" onClick={() => { setStep('email'); setCode(''); }}>Use a different email</button>
          </>
        )}
        {err && <p className="error">{err}</p>}
      </form>
      <p className="signin-foot">Chapter members on the roster get in right away. Anyone else is approved by an officer.</p>
    </div>
  );
}

function Pending({ me, reload }: { me: Profile; reload(): void }) {
  const [name, setName] = useState(me.full_name);
  const [phone, setPhone] = useState(me.phone);
  const [road, setRoad] = useState(me.road_name);
  const [saved, setSaved] = useState(!!me.full_name && me.status !== 'active');
  if (me.status === 'inactive')
    return (
      <div className="signin">
        <img className="signin-badge small" src="/logo.png" alt="" />
        <h2>No access</h2>
        <p className="muted">Your account isn’t active. Talk to a chapter officer if you think this is a mistake.</p>
        <button className="btn ghost" onClick={() => api.signOut()}>Sign out</button>
      </div>
    );
  return (
    <div className="signin">
      <img className="signin-badge small" src="/logo.png" alt="" />
      {saved ? (
        <>
          <h2>You’re on the list</h2>
          <p className="muted">An officer will approve you shortly. You’ll have full access once they do.</p>
          <button className="btn" onClick={reload}>Check again</button>
          <button className="link" onClick={() => api.signOut()}>Sign out</button>
        </>
      ) : (
        <form
          className="signin-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await api.updateMe({ ...me, full_name: name.trim(), phone: phone.trim(), road_name: road.trim() });
            if (me.status === 'active') { reload(); return; }   // approved already: just needed a name
            setSaved(true);
            api.sendPush('signup');   // alerts officers: "New member waiting for approval: {name}"
          }}
        >
          <h2>Welcome. Who are you?</h2>
          <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
          <label>Road name <span className="muted">(optional)</span><input value={road} onChange={(e) => setRoad(e.target.value)} /></label>
          <label>Cell phone<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <button className="btn">{me.status === 'active' ? 'Save and continue' : 'Request access'}</button>
        </form>
      )}
    </div>
  );
}
