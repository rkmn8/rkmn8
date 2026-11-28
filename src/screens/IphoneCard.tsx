import { useState } from 'react';
import { IInstall } from '../icons';
import { isIos, isStandalone } from '../push';

const DISMISS_KEY = 'rkmn8-iphone-card-dismissed';

/** iOS only allows web push for apps added to the Home Screen (iOS 16.4+). */
export function IphoneCard({ inline = false }: { inline?: boolean }) {
  const [hidden, setHidden] = useState(() => !inline && localStorage.getItem(DISMISS_KEY) === '1');
  if (!isIos() || isStandalone() || hidden) return null;
  return (
    <div className={`iphone-card ${inline ? 'inline' : 'card'}`}>
      <div className="iphone-head">
        <IInstall width={26} height={26} />
        <b>Get alerts on your iPhone</b>
        {!inline && (
          <button className="link" onClick={() => { localStorage.setItem(DISMISS_KEY, '1'); setHidden(true); }}>Later</button>
        )}
      </div>
      <p className="small">iPhone only sends app notifications after you add RKMN8 to your Home Screen (iOS 16.4 or newer).</p>
      <ol className="small">
        <li>In <b>Safari</b>, tap the <b>Share</b> button <span aria-hidden>(□↑)</span>.</li>
        <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        <li>Open <b>RKMN8</b> from your Home Screen and sign in.</li>
        <li>Go to <b>More → My profile</b> and tap <b>Enable notifications</b>.</li>
      </ol>
    </div>
  );
}
