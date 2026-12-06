// Annual report PDF and transactions CSV (loaded only when someone downloads them).
import type { ReportData } from './Finances';
import { money, niceDate, type BankLine, type LedgerEntry } from './types';

export async function reportPdf(r: ReportData, entries: LedgerEntry[]): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 54;
  let y = M;
  const need = (h: number) => { if (y + h > H - M) { doc.addPage(); y = M; } };
  const line = (label: string, amount: string, opts: { bold?: boolean; indent?: number; size?: number } = {}) => {
    need(18);
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal').setFontSize(opts.size ?? 11);
    doc.text(label, M + (opts.indent ?? 0), y);
    doc.text(amount, W - M, y, { align: 'right' });
    y += 17;
  };
  const rule = () => { doc.setDrawColor(200).setLineWidth(0.6).line(M, y - 11, W - M, y - 11); };
  const heading = (t: string) => {
    need(36); y += 8;
    doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(160, 20, 12).text(t.toUpperCase(), M, y);
    doc.setTextColor(0); y += 18;
  };

  doc.setFont('helvetica', 'bold').setFontSize(18).text('Red Knights MC · Minnesota Chapter 8', M, y); y += 22;
  doc.setFont('helvetica', 'normal').setFontSize(13).text(`Annual Financial Report · ${r.year}`, M, y); y += 16;
  doc.setFontSize(9).setTextColor(110).text(`Prepared ${niceDate(new Date().toISOString().slice(0, 10))} from the chapter app`, M, y);
  doc.setTextColor(0); y += 18;

  heading('Income');
  r.income.filter(([, n]) => n).forEach(([c, n]) => line(c, money(n), { indent: 10 }));
  y += 4; rule(); line('Total income', money(r.totalIn), { bold: true });

  heading('Expenses');
  r.expense.filter(([, n]) => n).forEach(([c, n]) => line(c, money(n), { indent: 10 }));
  y += 4; rule(); line('Total expenses', money(r.totalOut), { bold: true });

  y += 6; rule(); line(`Net for ${r.year}`, money(r.totalIn - r.totalOut), { bold: true, size: 13 });

  if (r.start != null) {
    heading('Cash');
    const net = r.totalIn - r.totalOut;
    line('Starting balance, January 1', money(r.start), { indent: 10 });
    line(`Net for ${r.year}`, `${net < 0 ? '-' : '+'}${money(Math.abs(net))}`, { indent: 10 });
    y += 4; rule();
    line(r.year === new Date().getFullYear() ? `Balance as of ${niceDate(new Date().toISOString().slice(0, 10))}` : 'Ending balance, December 31', money(r.start + net), { bold: true });
  }

  if (r.rideIn || r.rideOut) {
    heading('Annual ride');
    line('Registration, raffle and 50/50', money(r.rideIn), { indent: 10 });
    line('Giveaways', `-${money(r.rideOut)}`, { indent: 10 });
    y += 4; rule(); line('Ride net', money(r.rideIn - r.rideOut), { bold: true });
  }
  if (r.missingReceipts || r.unlogged) {
    need(30); y += 6;
    doc.setFont('helvetica', 'italic').setFontSize(9).setTextColor(110);
    if (r.missingReceipts) { doc.text(`${r.missingReceipts} purchase(s) have no receipt on file.`, M, y); y += 12; }
    if (r.unlogged) { doc.text(`${r.unlogged} bank transaction(s) were not logged as purchases or income.`, M, y); y += 12; }
    doc.setTextColor(0);
  }

  // Every transaction, oldest first.
  heading('Transactions');
  const cols = [M, M + 62, M + 190, W - M - 112, W - M];
  doc.setFont('helvetica', 'bold').setFontSize(8.5).setTextColor(110);
  doc.text('DATE', cols[0], y); doc.text('CATEGORY', cols[1], y); doc.text('DETAILS', cols[2], y); doc.text('RECEIPT', cols[3], y); doc.text('AMOUNT', cols[4], y, { align: 'right' });
  doc.setTextColor(0); y += 14;
  doc.setFont('helvetica', 'normal').setFontSize(9);
  for (const e of [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date))) {
    const details = doc.splitTextToSize([e.party, e.description].filter(Boolean).join(' · ') || '—', cols[3] - cols[2] - 10) as string[];
    need(12 * details.length + 4);
    doc.text(e.entry_date.slice(5).replace('-', '/'), cols[0], y);
    doc.text(e.category, cols[1], y);
    doc.text(details, cols[2], y);
    doc.text(e.kind === 'expense' ? (e.receipt_path ? 'Yes' : 'No') : '', cols[3], y);
    doc.text(`${e.kind === 'income' ? '' : '-'}${money(e.amount)}`, cols[4], y, { align: 'right' });
    y += 12 * details.length + 3;
  }
  if (!entries.length) { doc.setTextColor(110).text('None logged.', M, y); }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(140);
    doc.text(`RKMN8 · ${r.year} financial report · page ${i} of ${pages}`, W / 2, H - 28, { align: 'center' });
  }
  return doc.output('blob');
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per entry, ready for Excel or Google Sheets. */
export function ledgerCsv(entries: LedgerEntry[], lines: BankLine[]): Blob {
  const bank = new Map(lines.filter((l) => l.entry_id).map((l) => [l.entry_id!, l]));
  const head = ['Date', 'Type', 'Category', 'Paid to / received from', 'What for', 'Amount', 'Receipt', 'Bank date', 'Bank description'];
  const rows = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date)).map((e) => {
    const b = bank.get(e.id);
    return [e.entry_date, e.kind === 'income' ? 'Income' : 'Expense', e.category, e.party, e.description,
      (e.kind === 'income' ? e.amount : -e.amount).toFixed(2), e.receipt_path ? 'Yes' : 'No', b?.posted_on ?? '', b?.description ?? ''];
  });
  return new Blob([[head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
}
