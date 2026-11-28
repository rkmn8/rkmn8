import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IChevron, IChevronL, IClose } from '../icons';
import type { Photo } from '../types';

/**
 * Full-screen photo viewer. Swipe left/right (phones), tap the arrows, or use ← → keys. Esc or ✕ closes.
 */
export function Lightbox({ photos, index, onIndex, onClose, info, actions }: {
  photos: Photo[];
  index: number;
  onIndex(i: number): void;
  onClose(): void;
  info: ReactNode;
  actions: ReactNode;
}) {
  const photo = photos[index];
  const count = photos.length;
  const go = (d: number) => { if (count > 1) onIndex((index + d + count) % count); };
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    document.body.classList.add('noscroll');
    return () => { window.removeEventListener('keydown', k); document.body.classList.remove('noscroll'); };
  });

  // Preload the neighbors so swiping feels instant.
  useEffect(() => {
    for (const d of [1, -1]) {
      const n = photos[(index + d + count) % count];
      if (n) new Image().src = n.url;
    }
  }, [index, photos, count]);

  if (!photo) return null;
  return createPortal(
    <div className="lightbox" role="dialog" aria-label="Photo viewer">
      <div className="lb-top">
        <span className="lb-count">{index + 1} / {count}</span>
        <button className="lb-btn" onClick={onClose} aria-label="Close"><IClose /></button>
      </div>
      <div
        className="lb-stage"
        onTouchStart={(e) => { const t = e.touches[0]!; touch.current = { x: t.clientX, y: t.clientY }; }}
        onTouchEnd={(e) => {
          const s = touch.current; touch.current = null;
          if (!s) return;
          const t = e.changedTouches[0]!;
          const dx = t.clientX - s.x, dy = t.clientY - s.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
          else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) onClose();   // swipe down to close
        }}
      >
        <img key={photo.id} className="lb-img" src={photo.url} alt={photo.caption} draggable={false} />
        {count > 1 && (
          <>
            <button className="lb-btn lb-prev" onClick={() => go(-1)} aria-label="Previous photo"><IChevronL /></button>
            <button className="lb-btn lb-next" onClick={() => go(1)} aria-label="Next photo"><IChevron /></button>
          </>
        )}
      </div>
      <div className="lb-bottom">
        {photo.caption && <b className="lb-caption">{photo.caption}</b>}
        <div className="muted small">{info}</div>
        <div className="lb-actions">{actions}</div>
      </div>
    </div>,
    document.body,
  );
}
