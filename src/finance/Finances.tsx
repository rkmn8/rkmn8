import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Sheet, useAction, useClub } from '../club';
import { autoMatch, candidatesFor, readBankCsv } from './bank';
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, RIDE_EXPENSE, RIDE_INCOME, money, niceDate, today,
  type BankLine, type EntryKind, type LedgerEntry,
} from './types';

type Tab = 'activity' | 'bank' | 'report';
type Draft = { kind: EntryKind; id?: string; prefill?: Partial<LedgerEntry>; bankLineId?: string };

/** Finances: President, Treasurer and Quartermaster only (the database enforces it too). */
export function FinancesScreen() {
  const [entries, setEntries] = useState<LedgerEntry[] | null>(null);
  const [lines, setLines] = useState<BankLine[]>([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [tab, setTab] = useState<Tab>('activity');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [opening, setOpening] = useState<Record<number, number>>({});
  const [editingStart, setEditingStart] = useState(false);
  const load = useCallback(async () => {
    const [e, l, o] = await Promise.all([api.listLedger(), api.listBankLines(), api.listOpeningBalances()]);
    setEntries(e); setLines(l); setOpening(o);
    return { e, l };
  }, []);
  useEffect(() => { load(); }, [load]);

  /** Pair any unmatched bank lines with entries of the same amount (within 10 days), then refresh. */
  const rematch = useCallback(async () => {
    const { e, l } = await load();
    const pairs = autoMatch(l, e);
    for (const [lineId, entryId] of pairs) await api.matchBankLine(lineId, entryId);
    if (pairs.length) await load();
    return pairs.length;
  }, [load]);

  const inYear = (d: string) => d.startsWith(String(year));
  const yearEntries = (entries ?? []).filter((e) => inYear(e.entry_date));
  const yearLines = lines.filter((l) => inYear(l.posted_on));
  const years = useMemo(() => {
    const ys = new Set([new Date().getFullYear(), ...(entries ?? []).map((e) => +e.entry_date.slice(0, 4)), ...lines.map((l) => +l.posted_on.slice(0, 4))]);
    return [...ys].sort((a, b) => b - a);
  }, [entries, lines]);
  const inc = yearEntries.filter((e) => e.kind === 'income').reduce((s, e) => s + e.amount, 0);
  const out = yearEntries.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0);
  const unlogged = yearLines.filter((l) => !l.entry_id).length;
  const start = startingBalance(year, opening, entries ?? []);
  const isThisYear = year === new Date().getFullYear();

  return (
    <div className="screen">
      <div className="fin-year">
        <select value={year} onChange={(e) => setYear(+e.target.value)} aria-label="Year">
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>
      <div className="card fin-cash">
        {start ? (
          <>
            <span className="eyebrow">{isThisYear ? 'Cash on hand' : `Ending balance · Dec 31, ${year}`}</span>
            <b className={start.amount + inc - out < 0 ? 'neg' : ''}>{money(start.amount + inc - out)}</b>
            <button className="link" onClick={() => setEditingStart(true)}>
              Started {year} with {money(start.amount)}{start.carried ? ` (carried over from ${year - 1})` : ''} · Edit
            </button>
          </>
        ) : (
          <>
            <span className="eyebrow">Cash on hand</span>
            <button className="btn ghost small" onClick={() => setEditingStart(true)}>Add your {year} starting balance</button>
            <span className="muted small">The bank balance on January 1, {year}. Then cash on hand = starting balance + money in − money out.</span>
          </>
        )}
      </div>
      <div className="stats fin-stats">
        <div><b className="pos">{money(inc)}</b><span>Money in</span></div>
        <div><b className="neg">{money(out)}</b><span>Money out</span></div>
        <div><b>{money(inc - out)}</b><span>Net</span></div>
      </div>
      <div className="btn-row" style={{ margin: '12px 0' }}>
        <button className="btn" onClick={() => setDraft({ kind: 'expense' })}>Log a purchase</button>
        <button className="btn ghost" onClick={() => setDraft({ kind: 'income' })}>Log income</button>
      </div>
      <div className="seg full">
        <button className={tab === 'activity' ? 'on' : ''} onClick={() => setTab('activity')}>Activity</button>
        <button className={tab === 'bank' ? 'on' : ''} onClick={() => setTab('bank')}>Bank{unlogged ? ` (${unlogged})` : ''}</button>
        <button className={tab === 'report' ? 'on' : ''} onClick={() => setTab('report')}>Report</button>
      </div>

      {entries === null ? <p className="muted">Loading…</p>
        : tab === 'activity' ? <Activity entries={yearEntries} lines={lines} onOpen={(e) => setDraft({ kind: e.kind, id: e.id })} />
        : tab === 'bank' ? <Bank lines={yearLines} allLines={lines} entries={entries} rematch={rematch} reload={load}
            onLog={(l) => setDraft({
              kind: l.amount > 0 ? 'income' : 'expense', bankLineId: l.id,
              prefill: { entry_date: l.posted_on, amount: Math.abs(l.amount), party: l.description },
            })} />
        : <Report year={year} entries={yearEntries} lines={yearLines} start={start?.amount ?? null} />}

      {editingStart && (
        <StartingBalance year={year} current={opening[year]} carried={startingBalance(year, { ...opening, [year]: undefined as unknown as number }, entries ?? [])?.amount}
          onClose={() => setEditingStart(false)} onSaved={async () => { setEditingStart(false); await load(); }} />
      )}

      {draft && (
        <EntryForm draft={draft} entry={entries?.find((e) => e.id === draft.id)} bankLine={lines.find((l) => l.entry_id === draft.id)}
          onClose={() => setDraft(null)}
          onSaved={async (saved) => {
            setDraft(null);
            if (draft.bankLineId) { await api.matchBankLine(draft.bankLineId, saved.id); await load(); }
            else await rematch();
          }}
          onDeleted={async () => { setDraft(null); await load(); }} />
      )}
    </div>
  );
}

// ───────── Starting balance ─────────
/**
 * A year's January 1 balance: the one entered for that year, or else the previous year's ending balance
 * (its start + money in − money out), going back to the last year that has one entered.
 */
export function startingBalance(year: number, opening: Record<number, number>, entries: LedgerEntry[]): { amount: number; carried: boolean } | null {
  if (opening[year] != null) return { amount: opening[year], carried: false };
  const earlier = Object.keys(opening).map(Number).filter((y) => y < year && opening[y] != null);
  if (!earlier.length) return null;
  let y = Math.max(...earlier), amount = opening[y];
  for (; y < year; y++) {
    for (const e of entries) if (e.entry_date.startsWith(String(y))) amount += e.kind === 'income' ? e.amount : -e.amount;
  }
  return { amount: Math.round(amount * 100) / 100, carried: true };
}

function StartingBalance({ year, current, carried, onClose, onSaved }: {
  year: number; current?: number; carried?: number; onClose(): void; onSaved(): void;
}) {
  const { busy, run } = useAction();
  const [v, setV] = useState(current != null ? String(current) : '');
  return (
    <Sheet title={`${year} starting balance`} onClose={onClose}>
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const n = Number(v.replace(/[$,\s]/g, ''));
          if (v.trim() === '' || !isFinite(n)) throw new Error('Enter the balance');
          await api.setOpeningBalance(year, Math.round(n * 100) / 100);
          onSaved();
        }, 'Starting balance saved');
      }}>
        <label>Balance on January 1, {year}
          <input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="0.00" autoFocus />
        </label>
        <p className="muted small" style={{ margin: 0 }}>
          Use the bank account’s balance at the start of the year (the ending balance on the December {year - 1} statement).
          {carried != null && <> Without one, {year} carries over {money(carried)} from {year - 1}.</>}
        </p>
        <button className="btn" disabled={busy}>Save</button>
        {current != null && carried != null && (
          <button type="button" className="btn ghost small" disabled={busy}
            onClick={() => run(async () => { await api.setOpeningBalance(year, null); onSaved(); }, `Using ${money(carried)} from ${year - 1}`)}>
            Use {year - 1}’s ending balance instead
          </button>
        )}
      </form>
    </Sheet>
  );
}

// ───────── Activity ─────────
function Activity({ entries, lines, onOpen }: { entries: LedgerEntry[]; lines: BankLine[]; onOpen(e: LedgerEntry): void }) {
  const matched = new Set(lines.map((l) => l.entry_id));
  if (!entries.length) return <p className="muted">Nothing logged for this year yet. Tap <b>Log a purchase</b> to add one with its receipt.</p>;
  return (
    <div>
      {entries.map((e) => (
        <button key={e.id} className="card fin-row" onClick={() => onOpen(e)}>
          <span className="fin-date">{niceDate(e.entry_date).replace(/, \d{4}$/, '')}</span>
          <span className="grow">
            <b>{e.category}</b>
            <span className="muted small block">{[e.party, e.description].filter(Boolean).join(' · ') || '—'}</span>
            <span className="fin-flags">
              {e.kind === 'expense' && (e.receipt_path ? <span className="ok">Receipt</span> : <span className="warn">No receipt</span>)}
              {matched.has(e.id) ? <span className="ok">Bank ✓</span> : <span className="dim">Not in bank yet</span>}
            </span>
          </span>
          <span className={`fin-amt ${e.kind === 'income' ? 'pos' : 'neg'}`}>{e.kind === 'income' ? '+' : '−'}{money(e.amount)}</span>
        </button>
      ))}
    </div>
  );
}

// ───────── Log / edit an entry ─────────
const MAX_SIDE = 2000;
/** Phone photos can be 5+ MB; shrink them to a readable JPEG. PDFs and small files go up as they are. */
async function shrinkPhoto(f: File): Promise<{ blob: Blob; name: string }> {
  if (!f.type.startsWith('image/') || f.size < 1_200_000) return { blob: f, name: f.name };
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.82));
    return blob ? { blob, name: f.name.replace(/\.\w+$/, '') + '.jpg' } : { blob: f, name: f.name };
  } catch { return { blob: f, name: f.name }; }
}

function EntryForm({ draft, entry, bankLine, onClose, onSaved, onDeleted }: {
  draft: Draft; entry?: LedgerEntry; bankLine?: BankLine; onClose(): void; onSaved(e: LedgerEntry): void; onDeleted(): void;
}) {
  const { busy, run } = useAction();
  const base = entry ?? draft.prefill ?? {};
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? draft.kind);
  const [f, setF] = useState({
    entry_date: base.entry_date ?? today(),
    amount: base.amount ? String(base.amount) : '',
    category: base.category ?? '',
    party: base.party ?? '',
    description: base.description ?? '',
  });
  const [file, setFile] = useState<File | null>(null);
  const cats = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const openReceipt = () => run(async () => { window.open(await api.receiptUrl(entry!.receipt_path!), '_blank'); });

  return (
    <Sheet title={entry ? (kind === 'income' ? 'Income' : 'Purchase') : kind === 'income' ? 'Log income' : 'Log a purchase'} onClose={onClose}>
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const amount = Math.round(Number(f.amount.replace(/[$,\s]/g, '')) * 100) / 100;
          if (!(amount > 0)) throw new Error('Enter the amount');
          if (!f.category) throw new Error('Pick a category');
          if (!f.entry_date) throw new Error('Enter the date');
          const shrunk = file ? await shrinkPhoto(file) : null;
          const saved = await api.saveLedger(
            { id: entry?.id, kind, amount, entry_date: f.entry_date, category: f.category, party: f.party.trim(), description: f.description.trim() },
            shrunk?.blob ?? null, shrunk?.name,
          );
          onSaved(saved);
        }, 'Saved');
      }}>
        {!entry && (
          <div className="seg full">
            <button type="button" className={kind === 'expense' ? 'on' : ''} onClick={() => { setKind('expense'); set('category', ''); }}>Purchase</button>
            <button type="button" className={kind === 'income' ? 'on' : ''} onClick={() => { setKind('income'); set('category', ''); }}>Income</button>
          </div>
        )}
        <div className="two">
          <label>Amount<input inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0.00" autoFocus={!entry && !draft.prefill} /></label>
          <label>Date<input type="date" value={f.entry_date} onChange={(e) => set('entry_date', e.target.value)} /></label>
        </div>
        <label>Category
          <select value={f.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">Choose…</option>
            {cats.map((c) => <option key={c}>{c}</option>)}
            {f.category && !cats.includes(f.category) && <option>{f.category}</option>}
          </select>
        </label>
        <label>{kind === 'income' ? 'Received from' : 'Paid to'} <span className="muted">(optional)</span>
          <input value={f.party} onChange={(e) => set('party', e.target.value)} placeholder={kind === 'income' ? 'Member, business, ride…' : 'Store or person'} />
        </label>
        <label>What for <span className="muted">(optional)</span>
          <input value={f.description} onChange={(e) => set('description', e.target.value)} placeholder={kind === 'income' ? 'e.g. 2027 dues, 12 members' : 'e.g. 20 rockers'} />
        </label>
        <div className="fin-receipt">
          <span className="eyebrow">Receipt {kind === 'income' && <span className="muted">(optional)</span>}</span>
          {entry?.receipt_path && !file && (
            <button type="button" className="link" onClick={openReceipt}>Open {entry.receipt_name || 'receipt'} ↗</button>
          )}
          <label className="btn ghost small fin-file">
            {file ? `✓ ${file.name}` : entry?.receipt_path ? 'Replace photo or PDF' : 'Add a photo or PDF'}
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} hidden />
          </label>
        </div>
        {entry && (
          <p className="muted small" style={{ margin: 0 }}>
            {bankLine ? <>Matched to the bank: {niceDate(bankLine.posted_on)} · {bankLine.description || 'no description'}</> : 'Not matched to a bank transaction yet.'}
          </p>
        )}
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {entry && (
          <button type="button" className="btn danger small" disabled={busy}
            onClick={() => confirm('Delete this entry and its receipt?') && run(async () => { await api.deleteLedger(entry.id); onDeleted(); }, 'Deleted')}>
            Delete
          </button>
        )}
      </form>
    </Sheet>
  );
}

// ───────── Bank ─────────
function Bank({ lines, allLines, entries, rematch, reload, onLog }: {
  lines: BankLine[]; allLines: BankLine[]; entries: LedgerEntry[]; rematch(): Promise<number>; reload(): Promise<unknown>; onLog(l: BankLine): void;
}) {
  const { toast } = useClub();
  const { busy, run } = useAction();
  const [picking, setPicking] = useState<BankLine | null>(null);
  const [showMatched, setShowMatched] = useState(false);
  const open = lines.filter((l) => !l.entry_id);
  const done = lines.filter((l) => l.entry_id);
  const byId = new Map(entries.map((e) => [e.id, e]));

  async function importCsv(file: File) {
    const { lines: found, skipped, error } = readBankCsv(await file.text());
    if (error) throw new Error(error);
    if (!found.length) throw new Error('No transactions found in that file.');
    const span = found.map((l) => l.posted_on).sort();
    if (!confirm(`Found ${found.length} transactions from ${niceDate(span[0])} to ${niceDate(span[span.length - 1])}. Import them?`)) return;
    const added = await api.addBankLines(found);
    const matched = await rematch();
    toast(`${added} new${found.length - added ? `, ${found.length - added} already imported` : ''}${skipped ? `, ${skipped} rows skipped` : ''}. ${matched} matched automatically.`);
  }

  return (
    <div>
      <div className="card fin-import">
        <label className="btn small">
          Upload bank CSV
          <input type="file" accept=".csv,text/csv" hidden disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(() => importCsv(f)); }} />
        </label>
        <p className="muted small">
          On the bank’s website, download the account history as a <b>CSV</b> file, then upload it here. Each transaction is matched to
          the purchase or income with the same amount (within 10 days). Uploading overlapping dates is fine: nothing is added twice.
        </p>
      </div>

      <h3 className="section-title">Needs logging ({open.length})</h3>
      {!open.length && <p className="muted small">{lines.length ? 'Every bank transaction this year is matched.' : 'No bank transactions for this year yet.'}</p>}
      {open.map((l) => {
        const can = candidatesFor(l, entries, allLines);
        return (
          <div key={l.id} className="card fin-row bank">
            <span className="fin-date">{niceDate(l.posted_on).replace(/, \d{4}$/, '')}</span>
            <span className="grow">
              <b className="bank-desc">{l.description || 'Bank transaction'}</b>
              <span className="fin-actions">
                <button className="link" onClick={() => onLog(l)}>Log it</button>
                {can.length > 0 && <button className="link" onClick={() => setPicking(l)}>Match ({can.length})</button>}
              </span>
            </span>
            <span className={`fin-amt ${l.amount > 0 ? 'pos' : 'neg'}`}>{l.amount > 0 ? '+' : '−'}{money(Math.abs(l.amount))}</span>
          </div>
        );
      })}

      {done.length > 0 && (
        <>
          <button className="link" onClick={() => setShowMatched(!showMatched)} style={{ marginTop: 8 }}>
            {showMatched ? 'Hide' : 'Show'} matched ({done.length})
          </button>
          {showMatched && done.map((l) => {
            const e = byId.get(l.entry_id!);
            return (
              <div key={l.id} className="card fin-row bank matched">
                <span className="fin-date">{niceDate(l.posted_on).replace(/, \d{4}$/, '')}</span>
                <span className="grow">
                  <b className="bank-desc">{l.description || 'Bank transaction'}</b>
                  <span className="muted small block">✓ {e ? `${e.category}${e.party ? ` · ${e.party}` : ''}` : 'Matched'}</span>
                  <button className="link" onClick={() => run(async () => { await api.matchBankLine(l.id, null); await reload(); }, 'Unmatched')}>Unmatch</button>
                </span>
                <span className={`fin-amt ${l.amount > 0 ? 'pos' : 'neg'}`}>{l.amount > 0 ? '+' : '−'}{money(Math.abs(l.amount))}</span>
              </div>
            );
          })}
        </>
      )}

      {picking && (
        <Sheet title="Match to an entry" onClose={() => setPicking(null)}>
          <p className="muted small">{niceDate(picking.posted_on)} · {picking.description} · {money(Math.abs(picking.amount))}</p>
          {candidatesFor(picking, entries, allLines).map((e) => (
            <button key={e.id} className="card fin-row" disabled={busy}
              onClick={() => run(async () => { await api.matchBankLine(picking.id, e.id); setPicking(null); await reload(); }, 'Matched')}>
              <span className="fin-date">{niceDate(e.entry_date).replace(/, \d{4}$/, '')}</span>
              <span className="grow"><b>{e.category}</b><span className="muted small block">{[e.party, e.description].filter(Boolean).join(' · ')}</span></span>
              <span className="fin-amt">{money(e.amount)}</span>
            </button>
          ))}
        </Sheet>
      )}
    </div>
  );
}

// ───────── Annual report ─────────
export interface ReportData {
  year: number;
  income: [string, number][];
  expense: [string, number][];
  totalIn: number;
  totalOut: number;
  rideIn: number;
  rideOut: number;
  missingReceipts: number;
  unlogged: number;
  /** January 1 balance, if known. */
  start: number | null;
}

export function buildReport(year: number, entries: LedgerEntry[], lines: BankLine[], start: number | null = null): ReportData {
  const sum = (kind: EntryKind, cats: string[]) => {
    const extra = [...new Set(entries.filter((e) => e.kind === kind && !cats.includes(e.category)).map((e) => e.category))];
    return [...cats, ...extra].map((c) => [c, entries.filter((e) => e.kind === kind && e.category === c).reduce((s, e) => s + e.amount, 0)] as [string, number]);
  };
  const income = sum('income', INCOME_CATEGORIES), expense = sum('expense', EXPENSE_CATEGORIES);
  const total = (xs: [string, number][]) => xs.reduce((s, [, n]) => s + n, 0);
  const pick = (xs: [string, number][], cats: string[]) => total(xs.filter(([c]) => cats.includes(c)));
  return {
    year, income, expense, totalIn: total(income), totalOut: total(expense),
    rideIn: pick(income, RIDE_INCOME), rideOut: pick(expense, RIDE_EXPENSE),
    missingReceipts: entries.filter((e) => e.kind === 'expense' && !e.receipt_path).length,
    unlogged: lines.filter((l) => !l.entry_id).length,
    start,
  };
}

function Report({ year, entries, lines, start }: { year: number; entries: LedgerEntry[]; lines: BankLine[]; start: number | null }) {
  const { busy, run } = useAction();
  const r = buildReport(year, entries, lines, start);
  const rows = (xs: [string, number][]) => xs.filter(([, n]) => n).map(([c, n]) => (
    <div key={c} className="rep-line"><span>{c}</span><span>{money(n)}</span></div>
  ));
  const download = (blob: Blob, name: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  return (
    <div>
      {(r.missingReceipts > 0 || r.unlogged > 0) && (
        <p className="notice">
          Before you print: {[r.missingReceipts && `${r.missingReceipts} purchase${r.missingReceipts === 1 ? '' : 's'} without a receipt`,
            r.unlogged && `${r.unlogged} bank transaction${r.unlogged === 1 ? '' : 's'} not logged`].filter(Boolean).join(' and ')}.
        </p>
      )}
      <div className="card rep">
        <h3 className="section-title">Income</h3>
        {rows(r.income)}
        {!r.totalIn && <p className="muted small">None logged.</p>}
        <div className="rep-line total"><span>Total income</span><span>{money(r.totalIn)}</span></div>

        <h3 className="section-title">Expenses</h3>
        {rows(r.expense)}
        {!r.totalOut && <p className="muted small">None logged.</p>}
        <div className="rep-line total"><span>Total expenses</span><span>{money(r.totalOut)}</span></div>

        <div className={`rep-line net ${r.totalIn - r.totalOut < 0 ? 'neg' : 'pos'}`}><span>Net for {year}</span><span>{money(r.totalIn - r.totalOut)}</span></div>

        {r.start != null && (
          <>
            <h3 className="section-title">Cash</h3>
            <div className="rep-line"><span>Starting balance, Jan 1</span><span>{money(r.start)}</span></div>
            <div className="rep-line"><span>Net for {year}</span><span>{r.totalIn - r.totalOut < 0 ? '−' : '+'}{money(Math.abs(r.totalIn - r.totalOut))}</span></div>
            <div className="rep-line total"><span>{year === new Date().getFullYear() ? 'Cash on hand today' : `Ending balance, Dec 31`}</span><span>{money(r.start + r.totalIn - r.totalOut)}</span></div>
          </>
        )}

        {(r.rideIn > 0 || r.rideOut > 0) && (
          <>
            <h3 className="section-title">Annual ride</h3>
            <div className="rep-line"><span>Registration, raffle and 50/50</span><span>{money(r.rideIn)}</span></div>
            <div className="rep-line"><span>Giveaways</span><span>−{money(r.rideOut)}</span></div>
            <div className="rep-line total"><span>Ride net</span><span>{money(r.rideIn - r.rideOut)}</span></div>
          </>
        )}
      </div>
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn" disabled={busy} onClick={() => run(async () => {
          const { reportPdf } = await import('./report');
          download(await reportPdf(r, entries), `RKMN8 Annual Financial Report ${year}.pdf`);
        })}>Download PDF</button>
        <button className="btn ghost" disabled={busy} onClick={() => run(async () => {
          const { ledgerCsv } = await import('./report');
          download(ledgerCsv(entries, lines), `RKMN8 transactions ${year}.csv`);
        })}>Spreadsheet (CSV)</button>
      </div>
      <p className="muted small">The PDF has the totals and every transaction. The spreadsheet opens in Excel or Google Sheets.</p>
    </div>
  );
}
