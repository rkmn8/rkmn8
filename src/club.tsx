import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IClose } from './icons';
import type { Profile } from './types';
import { initials } from './util';

export interface Club {
  me: Profile;
  isOfficer: boolean;
  members: Map<string, Profile>;
  reloadMembers(): Promise<void>;
  reloadMe(): Promise<void>;
  toast(msg: string): void;
}

export const ClubCtx = createContext<Club>(null as unknown as Club);
export const useClub = () => useContext(ClubCtx);

export function displayName(p: Profile | undefined | null) {
  if (!p) return 'Member';
  const name = p.full_name || p.email;
  return p.road_name ? `${name} “${p.road_name}”` : name;
}

export function Avatar({ p, size = 40 }: { p: Profile | undefined | null; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (p?.photo_url) return <img className="avatar" style={style} src={p.photo_url} alt="" />;
  return (
    <span className="avatar" style={style} aria-hidden>
      {initials(p?.full_name || p?.email || '?')}
    </span>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.classList.add('noscroll');
    return () => {
      window.removeEventListener('keydown', k);
      document.body.classList.remove('noscroll');
    };
  }, [onClose]);
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><IClose width={18} height={18} /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The member list is loaded once at startup. When content shows up from someone we don't know yet
 * (they joined after this phone loaded the list), reload it so their name and photo appear.
 */
export function useKnownMembers(ids: (string | null | undefined)[]) {
  const { members, reloadMembers } = useClub();
  const tried = useRef(new Set<string>());
  useEffect(() => {
    const missing = ids.filter((id): id is string => !!id && !members.has(id) && !tried.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => tried.current.add(id));
    reloadMembers();
  }, [ids.join(','), members]);  // eslint-disable-line react-hooks/exhaustive-deps
}

/** Renders a button into the top bar's action slot (always visible, never covered by floating badges). */
export function TopAction({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSlot(document.getElementById('topbar-action')); }, []);
  return slot ? createPortal(children, slot) : null;
}

/** Runs an async action, shows errors as a toast, and tracks busy state. */
export function useAction() {
  const { toast } = useClub();
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message || 'Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}
