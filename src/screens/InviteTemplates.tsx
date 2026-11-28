import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Sheet, useClub } from '../club';
import { IMail, IText } from '../icons';
import { APP_URL } from '../config';

type Kind = 'member' | 'prospect';

/** Ready-to-send invite messages. Officers can tweak the text before sending. */
export const TEMPLATES: Record<Kind, { label: string; subject: string; body: string }> = {
  member: {
    label: 'Chapter member',
    subject: 'Join the MN Red Knights Chapter 8 app',
    body: `You're invited to the MN Red Knights Chapter 8 app: ride calendar, dispatches from the officers, chapter chat and photos, all in one place.

1. Open ${APP_URL} on your phone
2. Enter your email and tap "Send my sign-in code"
3. Type in the 6-digit code from your email

You're on the chapter roster, so you're in right away.

Get alerts: on iPhone, tap Share → Add to Home Screen, open RKMN8 from your Home Screen, then More → My profile → Enable notifications. On Android, use Chrome's menu → Install app.

See you on the road!
MN Red Knights Chapter 8`,
  },
  prospect: {
    label: 'Potential member',
    subject: 'Ride with the MN Red Knights Chapter 8',
    body: `Thinking about riding with the MN Red Knights Chapter 8? Our chapter app has the ride calendar, meeting dates and locations, and club news.

1. Open ${APP_URL} on your phone
2. Enter your email and tap "Send my sign-in code"
3. Type in the 6-digit code from your email, then add your name

A chapter officer will approve you, and you'll see the calendar and chapter news.

Questions? Reply here or email mn8@redknightsmc.com.
MN Red Knights Chapter 8`,
  },
};

export function InviteTemplates({ onClose }: { onClose(): void }) {
  const { toast } = useClub();
  const [kind, setKind] = useState<Kind>('member');
  const [text, setText] = useState(TEMPLATES.member.body);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const t = TEMPLATES[kind];

  useEffect(() => { setText(TEMPLATES[kind].body); }, [kind]);
  useEffect(() => {
    QRCode.toDataURL(APP_URL, { width: 560, margin: 2, color: { dark: '#0a0a0b', light: '#ffffff' } }).then(setQr);
  }, []);

  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Copied. Paste it anywhere.'));
  const share = () => navigator.share({ title: t.subject, text }).catch(() => {});
  // No number: the officer picks recipients (or a group) in their own Messages app.
  const smsHref = `sms:?&body=${encodeURIComponent(text)}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(text)}`;

  return (
    <Sheet title="Invite templates" onClose={onClose}>
      <div className="seg full">
        {(Object.keys(TEMPLATES) as Kind[]).map((k) => (
          <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{TEMPLATES[k].label}</button>
        ))}
      </div>
      <p className="muted small tmpl-note">
        {kind === 'member'
          ? 'For people on the roster: they’re approved the moment they sign in.'
          : 'For people not on the roster yet: they sign in, then an officer approves them (you’ll get an alert). Add them to the roster first if you want them in right away.'}
      </p>
      <textarea className="tmpl-text" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="btn-row">
        <a className="btn" href={smsHref}><IText width={18} height={18} /> Text</a>
        <a className="btn" href={mailHref}><IMail width={18} height={18} /> Email</a>
      </div>
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn ghost" onClick={copy}>Copy text</button>
        {'share' in navigator
          ? <button className="btn ghost" onClick={share}>Share…</button>
          : <button className="btn ghost" onClick={() => setShowQr(!showQr)}>QR code</button>}
      </div>
      {'share' in navigator && (
        <button className="link" onClick={() => setShowQr(!showQr)}>{showQr ? 'Hide QR code' : 'Show QR code for meetings & events'}</button>
      )}
      {showQr && qr && (
        <div className="qr">
          <img src={qr} alt={`QR code for ${APP_URL}`} />
          <b>Scan to join the RKMN8 app</b>
          <span className="muted small">{APP_URL.replace('https://', '')}</span>
          <a className="link" href={qr} download="rkmn8-app-qr.png">Download for a flyer</a>
        </div>
      )}
      <p className="muted small">Edits here are just for this message. To text or email one person and track who’s invited, open them in the roster.</p>
    </Sheet>
  );
}
