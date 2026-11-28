// Builds the signed membership application as a PDF (loaded only when an officer needs it).
import type { Application, Prospect } from './types';
import { duesFor, visible } from './types';

const fmt = (iso: string, time = false) =>
  new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: 'long', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' } : {}),
  });

async function toDataUrl(url: string) {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
}

export function applicationFileName(p: Prospect, a: Application) {
  const name = `${a.answers.first_name || p.first_name} ${a.answers.last_name || p.last_name}`.replace(/[^\w .'-]+/g, '').trim();
  return { name, file: `Membership Application - ${name} - ${a.signed_at.slice(0, 10)}.pdf`, title: `Membership Application – ${name}` };
}

export async function buildApplicationPdf(p: Prospect, a: Application, decision: { by: string; office: string } | null): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48;
  const RED: [number, number, number] = [150, 16, 10], GOLD: [number, number, number] = [176, 128, 30];
  let y = M;
  const cfg = a.form_snapshot.config;
  const need = (h: number) => { if (y + h > H - M) { doc.addPage(); y = M; } };
  const text = (s: string, size = 10, style: 'normal' | 'bold' = 'normal', color: [number, number, number] = [20, 20, 20], x = M, width = W - 2 * M) => {
    doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color);
    const lines = doc.splitTextToSize(s, width) as string[];
    need(lines.length * size * 1.3);
    doc.text(lines, x, y + size); y += lines.length * size * 1.3;
  };
  const rule = (color = GOLD) => { need(10); doc.setDrawColor(...color); doc.setLineWidth(1.2); doc.line(M, y + 4, W - M, y + 4); y += 12; };
  const heading = (s: string) => { need(60); y += 6; text(s.toUpperCase(), 10.5, 'bold', RED); rule(); };   // keep with its content

  // Header
  try { doc.addImage(await toDataUrl('/logo.png'), 'PNG', M, y - 6, 58, 58); } catch { /* logo optional */ }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...RED);
  doc.text('Red Knights International Firefighters Motorcycle Club', M + 70, y + 14);
  doc.setFontSize(12); doc.setTextColor(20, 20, 20);
  doc.text(`${cfg.chapter_name} — Membership Application`, M + 70, y + 32);
  doc.setFont('helvetica', 'italic'); doc.setFontSize(10); doc.setTextColor(...GOLD);
  doc.text(`“${cfg.motto}”`, M + 70, y + 48);
  y += 66; rule(RED);

  // Answers, using the form exactly as the applicant saw it
  for (const s of cfg.sections) {
    const fields = s.fields.filter((f) => visible(f, a.answers) && a.answers[f.key]);
    if (!fields.length) continue;
    heading(s.title);
    for (const f of fields) {
      const value = f.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(a.answers[f.key]!)
        ? new Date(a.answers[f.key] + 'T12:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
        : a.answers[f.key]!;
      const labelW = 190;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const lab = doc.splitTextToSize(f.label, labelW - 10) as string[];
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
      const val = doc.splitTextToSize(value, W - 2 * M - labelW) as string[];
      const h = Math.max(lab.length * 12, val.length * 13.5) + 5;
      need(h);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(110, 110, 110); doc.text(lab, M, y + 10);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(20, 20, 20); doc.text(val, M + labelW, y + 10);
      y += h;
    }
  }

  // Terms as shown to the applicant
  heading('Club terms at the time of signing');
  if (cfg.dues_first_year != null) {
    const d = duesFor(cfg, a.answers);
    text(`First-year dues for this application: $${d.total!.toFixed(2)}${d.social ? ` ($${Number(d.base).toFixed(2)} + $${d.social.toFixed(2)} social member)` : ''}`, 10, 'bold');
    text(cfg.dues_text, 9.5);
  }
  if (cfg.application_fee_active != null) text(`Active & Associate application fee: $${Number(cfg.application_fee_active).toFixed(2)}`, 9.5);
  if (cfg.application_fee_social != null) text(`Social member application fee: $${Number(cfg.application_fee_social).toFixed(2)}`, 9.5);
  text(`Make checks payable to: ${cfg.payable_to}`, 9.5);
  y += 4; text(cfg.patch_policy, 9.5);

  // Signature
  heading('Applicant signature');
  text(cfg.acknowledgement, 9.5, 'normal');
  y += 6;
  need(110);
  try {
    doc.setDrawColor(200, 200, 200); doc.setLineWidth(0.6); doc.rect(M, y, 260, 90);
    doc.addImage(await toDataUrl(a.signature_url), 'PNG', M + 4, y + 4, 252, 82);
  } catch { doc.text('(signature image unavailable)', M + 8, y + 45); }
  y += 98;
  text(`Signed electronically by ${a.signed_name} on ${fmt(a.signed_at, true)}.`, 9.5, 'bold');
  text(`The applicant checked “I agree”, typed their name and drew their signature on their own device${a.ip ? ` (IP ${a.ip})` : ''}.`, 8.5, 'normal', [110, 110, 110]);

  // Membership committee
  heading('Membership committee');
  text(`Membership type: ${p.membership_type ?? a.answers.membership_type ?? '—'}`, 10.5, 'bold');
  if (p.status === 'accepted' || p.status === 'rejected') {
    text(`Application ${p.status === 'accepted' ? 'ACCEPTED' : 'REJECTED'} on ${fmt(p.decided_at!)}.`, 10.5, 'bold', p.status === 'accepted' ? [20, 110, 40] : RED);
    if (decision) text(`Approved electronically in the RKMN8 app by ${decision.by}${decision.office ? `, ${decision.office}` : ''}, who affirms the applicant was properly vetted and given the correct membership status.`, 9.5);
    if (p.decision_note) text(`Note: ${p.decision_note}`, 9.5);
  } else {
    text('Pending review.', 10);
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(130, 130, 130);
    doc.text(`RKMN8 membership application · ${a.signed_name} · page ${i} of ${pages}`, M, H - 24);
  }
  return doc.output('blob');
}
