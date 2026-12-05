// Reading a bank's CSV download, and matching bank lines to logged purchases and income.
import { signed, type BankLine, type LedgerEntry, type NewBankLine } from './types';

/** Splits CSV text into rows, handling quoted fields ("a, b"), doubled quotes and CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

/** "03/15/2026", "3/5/26", "2026-03-15" → "2026-03-15". */
function toYmd(s: string): string | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  return null;
}

/** "$1,234.50", "(45.00)", "-45", "" → number or null. */
function toNum(s: string | undefined): number | null {
  if (s == null) return null;
  const t = s.trim();
  if (!t) return null;
  const neg = /^\(.*\)$/.test(t) || t.startsWith('-') || t.endsWith('-');
  const n = Number(t.replace(/[^0-9.]/g, ''));
  if (!isFinite(n) || t.replace(/[^0-9]/g, '') === '') return null;
  return Math.round((neg ? -n : n) * 100) / 100;
}

export interface CsvResult { lines: NewBankLine[]; skipped: number; error?: string }

/**
 * Reads the transaction history most banks and credit unions export: a header row with a date column,
 * a description column, and either one signed Amount column or separate Debit / Credit columns.
 */
export function readBankCsv(text: string): CsvResult {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  const headerAt = rows.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /amount|debit|credit|withdraw|deposit/i.test(c)));
  if (headerAt < 0) return { lines: [], skipped: 0, error: 'Couldn’t find the column headings (Date, Description, Amount). Download the history as CSV from the bank’s website and try again.' };
  const h = rows[headerAt].map((c) => c.trim().toLowerCase());
  const find = (...res: RegExp[]) => { for (const re of res) { const i = h.findIndex((c) => re.test(c)); if (i >= 0) return i; } return -1; };
  const iDate = find(/^post(ed|ing)? ?date/, /^date$/, /transaction date/, /date/);
  const iDesc = find(/^description$/, /description/, /memo/, /payee/, /name/, /details/);
  const iMemo = find(/^memo$/, /^extended description$/);
  const iAmt = find(/^amount$/, /amount/);
  const iOut = find(/debit/, /withdraw/);
  const iIn = find(/credit/, /deposit/);
  const iType = find(/^(transaction )?type$/, /credit\/debit|debit\/credit/);

  const seen = new Map<string, number>();
  const lines: NewBankLine[] = [];
  let skipped = 0;
  for (const r of rows.slice(headerAt + 1)) {
    const date = toYmd(r[iDate] ?? '');
    let amount: number | null = null;
    if (iOut >= 0 || iIn >= 0) {
      const out = toNum(r[iOut]), inn = toNum(r[iIn]);
      if (out) amount = -Math.abs(out);
      else if (inn) amount = Math.abs(inn);
    }
    if (amount == null && iAmt >= 0) {
      amount = toNum(r[iAmt]);
      // Some banks show every amount as positive with a separate "Debit"/"Credit" type column.
      if (amount != null && iType >= 0 && /debit|withdraw/i.test(r[iType] ?? '')) amount = -Math.abs(amount);
    }
    if (!date || !amount) { skipped++; continue; }
    let desc = (r[iDesc] ?? '').trim().replace(/\s+/g, ' ');
    if (iMemo >= 0 && iMemo !== iDesc && r[iMemo]?.trim()) desc = `${desc} ${r[iMemo].trim()}`.trim();
    const key = `${date}|${amount.toFixed(2)}|${desc.toLowerCase()}`;
    const n = (seen.get(key) ?? 0) + 1;    // identical lines on the same day stay separate
    seen.set(key, n);
    lines.push({ posted_on: date, amount, description: desc, fingerprint: `${key}|${n}` });
  }
  return { lines, skipped };
}

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000;

/** Entries a bank line could be: same amount and direction, within 10 days, not already matched. */
export function candidatesFor(line: BankLine, entries: LedgerEntry[], lines: BankLine[]) {
  const taken = new Set(lines.filter((l) => l.entry_id && l.id !== line.id).map((l) => l.entry_id));
  return entries
    .filter((e) => !taken.has(e.id) && Math.abs(signed(e) - line.amount) < 0.005 && days(e.entry_date, line.posted_on) <= 10)
    .sort((a, b) => days(a.entry_date, line.posted_on) - days(b.entry_date, line.posted_on));
}

/**
 * Automatic matching: pairs each unmatched bank line with an entry of the same amount within 10 days,
 * closest date first. Returns [bank line id, entry id] pairs to save.
 */
export function autoMatch(lines: BankLine[], entries: LedgerEntry[]): [string, string][] {
  const work = lines.map((l) => ({ ...l }));
  const pairs: [string, string][] = [];
  for (const l of [...work].filter((x) => !x.entry_id).sort((a, b) => a.posted_on.localeCompare(b.posted_on))) {
    const best = candidatesFor(l, entries, work)[0];
    if (best) { l.entry_id = best.id; pairs.push([l.id, best.id]); }
  }
  return pairs;
}
