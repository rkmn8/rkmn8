import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface SignaturePadHandle { toDataUrl(): string | null; clear(): void }

/** Finger/mouse signature. Exports a transparent PNG; null if nothing was drawn. */
export const SignaturePad = forwardRef<SignaturePadHandle, { onChange?(signed: boolean): void }>(function SignaturePad({ onChange }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const ink = useRef(0);
  const [signed, setSigned] = useState(false);

  const setup = () => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = '#0b1a3a';
    ink.current = 0; setSigned(false); onChange?.(false);
  };
  useEffect(() => {
    setup();
    const onResize = () => { if (!ink.current) setup(); };   // don't wipe a signature on rotate/scroll bars
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    toDataUrl: () => (ink.current > 25 ? canvas.current!.toDataURL('image/png') : null),
    clear: setup,
  }));

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    canvas.current!.setPointerCapture(e.pointerId);
    drawing.current = true; last.current = pos(e);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const p = pos(e), g = canvas.current!.getContext('2d')!;
    g.beginPath(); g.moveTo(last.current.x, last.current.y); g.lineTo(p.x, p.y); g.stroke();
    ink.current += Math.hypot(p.x - last.current.x, p.y - last.current.y);
    last.current = p;
    if (!signed && ink.current > 25) { setSigned(true); onChange?.(true); }
  };
  const up = () => { drawing.current = false; last.current = null; };

  return (
    <div className="sig">
      <canvas ref={canvas} className="sig-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        aria-label="Signature box: sign with your finger" role="img" />
      {!signed && <span className="sig-hint">Sign here with your finger</span>}
      <div className="sig-line" />
      <button type="button" className="link" onClick={setup}>Clear</button>
    </div>
  );
});
