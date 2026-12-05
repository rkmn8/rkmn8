// Chapter finances: purchases and income, the bank's history, and how they match up.

export type EntryKind = 'income' | 'expense';

export interface LedgerEntry {
  id: string;
  entry_date: string;          // YYYY-MM-DD
  kind: EntryKind;
  category: string;
  amount: number;              // always positive; kind says which way it went
  description: string;
  party: string;               // paid to / received from
  receipt_path: string | null;
  receipt_name: string | null;
  created_by: string | null;
  created_at: string;
}

export interface BankLine {
  id: string;
  posted_on: string;           // YYYY-MM-DD
  amount: number;              // money in positive, money out negative
  description: string;
  fingerprint: string;
  entry_id: string | null;     // the purchase or income it matches
}

export type NewBankLine = Pick<BankLine, 'posted_on' | 'amount' | 'description' | 'fingerprint'>;

/** The chapter's categories. "Ride" ones roll up into the annual ride's subtotal on the report. */
export const INCOME_CATEGORIES = ['Member dues', 'Ride registration', 'Ride raffle', 'Ride 50/50', 'Donations received', 'Other income'];
export const EXPENSE_CATEGORIES = ['Donations to individuals', 'Ride giveaways', 'International dues', 'Patches', 'Branded apparel', 'Other expense'];
export const RIDE_INCOME = ['Ride registration', 'Ride raffle', 'Ride 50/50'];
export const RIDE_EXPENSE = ['Ride giveaways'];

export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const niceDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
/** Signed amount as the bank would show it. */
export const signed = (e: Pick<LedgerEntry, 'kind' | 'amount'>) => (e.kind === 'income' ? e.amount : -e.amount);
