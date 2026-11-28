import type { ClubEvent } from './types';

export const TZ = 'America/Chicago';

export function shrinkImage(file: File, maxSide: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read image'))), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('That file is not a photo this phone can read'));
    img.src = URL.createObjectURL(file);
  });
}

export const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(b);
  });

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const sameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b);

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...opts });
}
export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
export function fmtWhen(ev: ClubEvent) {
  const s = new Date(ev.starts_at);
  const e = ev.ends_at ? new Date(ev.ends_at) : null;
  const date = fmtDate(ev.starts_at, { year: s.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
  if (ev.all_day) {
    if (e && !sameDay(s, e)) return `${date} – ${fmtDate(ev.ends_at!)}`;
    return `${date} · All day`;
  }
  return `${date} · ${fmtTime(ev.starts_at)}${e ? ` – ${fmtTime(ev.ends_at!)}` : ''}`;
}

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(iso, { weekday: undefined, year: 'numeric' });
}

export function mapsUrl(ev: ClubEvent) {
  const q = [ev.location_name, ev.address].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

// ── "Add to my calendar" for a single event ──
const icsStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsDay = (d: Date) => dayKey(d).replace(/-/g, '');
const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

function endOf(ev: ClubEvent) {
  return ev.ends_at ? new Date(ev.ends_at) : new Date(new Date(ev.starts_at).getTime() + 2 * 3600_000);
}

export function downloadIcs(ev: ClubEvent) {
  const s = new Date(ev.starts_at);
  const e = endOf(ev);
  const loc = [ev.location_name, ev.address].filter(Boolean).join(', ');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RKMN8//EN', 'BEGIN:VEVENT',
    `UID:${ev.id}@rkmn8`, `DTSTAMP:${icsStamp(new Date())}`,
    ...(ev.all_day
      ? [`DTSTART;VALUE=DATE:${icsDay(s)}`, `DTEND;VALUE=DATE:${icsDay(new Date((ev.ends_at ? e : s).getTime() + 86400_000))}`]
      : [`DTSTART:${icsStamp(s)}`, `DTEND:${icsStamp(e)}`]),
    `SUMMARY:${icsEsc(ev.title)}`,
    ...(loc ? [`LOCATION:${icsEsc(loc)}`] : []),
    ...(ev.details ? [`DESCRIPTION:${icsEsc(ev.details)}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${ev.title.replace(/[^\w ]+/g, '').trim() || 'event'}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function googleCalUrl(ev: ClubEvent) {
  const s = new Date(ev.starts_at);
  const e = endOf(ev);
  const dates = ev.all_day
    ? `${icsDay(s)}/${icsDay(new Date((ev.ends_at ? e : s).getTime() + 86400_000))}`
    : `${icsStamp(s)}/${icsStamp(e)}`;
  const p = new URLSearchParams({
    action: 'TEMPLATE', text: ev.title, dates, details: ev.details,
    location: [ev.location_name, ev.address].filter(Boolean).join(', '),
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

// datetime-local input helpers (local time)
export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return `${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const fromLocalInput = (v: string) => new Date(v).toISOString();

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';
