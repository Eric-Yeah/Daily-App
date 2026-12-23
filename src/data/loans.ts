// "Verliehen und geschuldet": money and things lent or borrowed (table daily.loans, protected by RLS).
// Private on purpose: this data is loaded only by its own card and page. It is not part of the DataSource blocks,
// so it never reaches the read-aloud text, and the Edge Functions (AI) have no rights on the table.
// loansPrivacy.test.ts guards this.
import { useEffect, useState } from 'preact/hooks';
import { currentSession } from '../lib/auth';
import { formatDayShort, parseInputNumber } from '../lib/format';
import { useResync } from '../lib/resync';
import { getSettings } from '../lib/settings';
import { daily } from '../lib/supabase';
import { failed, ok, type Block } from './types';

export type Direction = 'lent' | 'borrowed';

export interface Loan {
  id: string;
  direction: Direction;
  person: string;
  amount: number | null; // exactly one of amount and item is set
  item: string | null;
  loanDate: string; // "2026-10-12"
  dueDate: string | null;
  done: boolean;
  doneAt: string | null;
  createdAt: string;
}

export interface LoanDraft {
  id?: string;
  direction: Direction;
  person: string;
  amount: number | null;
  item: string | null;
  loanDate: string;
  dueDate: string | null;
}

export interface LoanStore {
  load(): Promise<Block<Loan[]>>;
  /** These return an error text, or null when it worked. */
  save(draft: LoanDraft): Promise<string | null>;
  setDone(id: string, done: boolean): Promise<string | null>;
  remove(id: string): Promise<string | null>;
  subscribe(listener: () => void): () => void;
}

// ---------- Pure logic ----------

export const isOverdue = (l: Pick<Loan, 'dueDate'>, today: string): boolean => l.dueDate !== null && l.dueDate < today;

/** How many days ahead "Heute" shows an entry that has to come back. */
export const LOAN_DUE_DAYS = 3;

/** Overdue or due within the next days: worth a place on "Heute". Entries without a date never are. */
export function isDueSoon(l: Pick<Loan, 'dueDate'>, today: string): boolean {
  if (!l.dueDate) return false;
  const limit = new Date(Date.parse(`${today}T12:00:00Z`) + LOAN_DUE_DAYS * 86400000).toISOString().slice(0, 10);
  return l.dueDate <= limit;
}

/** Earliest "zurück bis" first (so overdue ones lead), entries without a due date last, then the oldest first. */
export function sortLoans(loans: Loan[]): Loan[] {
  const due = (l: Loan) => l.dueDate ?? '9999-12-31';
  return [...loans].sort((a, b) => due(a).localeCompare(due(b)) || a.loanDate.localeCompare(b.loanDate) || a.createdAt.localeCompare(b.createdAt));
}

/** Done entries, the most recently finished first. */
export function sortDone(loans: Loan[]): Loan[] {
  return loans.filter((l) => l.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
}

/** Sums of the open money entries; things do not count. Null when there is no open money entry. */
export function loanTotals(loans: Loan[]): { lent: number; borrowed: number } | null {
  const money = loans.filter((l) => !l.done && l.amount !== null);
  if (!money.length) return null;
  // Add up in cents, so 0.1 + 0.2 stays 0.3.
  const sum = (d: Direction) => money.filter((l) => l.direction === d).reduce((s, l) => s + Math.round(l.amount! * 100), 0) / 100;
  return { lent: sum('lent'), borrowed: sum('borrowed') };
}

/** "So., 20. Dez.", with the year when it is not the current one. Non-breaking, so it wraps as a whole. */
export function formatLoanDay(day: string, today: string): string {
  const text = formatDayShort(new Date(`${day}T00:00:00Z`), 'UTC');
  return (day.slice(0, 4) === today.slice(0, 4) ? text : `${text} ${day.slice(0, 4)}`).replace(/ /g, '\u00a0');
}

/** The line below the name, e.g. "verliehen · zurück bis Mo., 28. Dez." */
export function loanStatus(l: Loan, today: string): string {
  const what = l.direction === 'lent' ? 'verliehen' : 'geliehen';
  if (l.done) return `${what} am ${formatLoanDay(l.loanDate, today)}`;
  if (!l.dueDate) return `${what} am ${formatLoanDay(l.loanDate, today)}`;
  if (l.dueDate === today) return `${what} · heute zurück`;
  return isOverdue(l, today)
    ? `${what} · überfällig seit ${formatLoanDay(l.dueDate, today)}`
    : `${what} · zurück bis ${formatLoanDay(l.dueDate, today)}`;
}

export interface LoanInput {
  direction: Direction;
  person: string;
  kind: 'money' | 'item';
  amount: string;
  item: string;
  loanDate: string;
  dueDate: string;
}
export type LoanErrors = Partial<Record<'person' | 'amount' | 'item' | 'loanDate' | 'dueDate' | 'form', string>>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 1_000_000;

/** Checks the form (same limits as the database) and returns either the draft or the errors per field. */
export function parseLoan(input: LoanInput): { draft: LoanDraft; errors: null } | { draft: null; errors: LoanErrors } {
  const errors: LoanErrors = {};
  const person = input.person.trim();
  const item = input.item.trim();
  const amount = parseInputNumber(input.amount);
  if (!person || person.length > 60) errors.person = 'Bitte eine Person eintragen.';
  if (input.kind === 'money') {
    if (amount === null || amount <= 0 || amount > MAX_AMOUNT) errors.amount = 'Bitte einen Betrag eintragen, z. B. 12,50.';
    else if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) errors.amount = 'Höchstens zwei Stellen nach dem Komma, z. B. 12,50.';
  } else if (!item || item.length > 120) errors.item = 'Bitte einen Gegenstand eintragen.';
  if (!DAY.test(input.loanDate)) errors.loanDate = 'Bitte ein Datum wählen.';
  else if (input.dueDate && input.dueDate < input.loanDate) errors.dueDate = 'Liegt vor dem Datum.';
  if (Object.keys(errors).length) return { draft: null, errors };
  return {
    draft: {
      direction: input.direction,
      person,
      amount: input.kind === 'money' ? amount : null,
      item: input.kind === 'item' ? item : null,
      loanDate: input.loanDate,
      dueDate: input.dueDate || null,
    },
    errors: null,
  };
}

// ---------- Stores ----------

interface Row {
  id: string;
  direction: Direction;
  person: string;
  amount: number | string | null;
  item: string | null;
  loan_date: string;
  due_date: string | null;
  done: boolean;
  done_at: string | null;
  created_at: string;
}

const toLoan = (r: Row): Loan => ({
  id: r.id,
  direction: r.direction,
  person: r.person,
  amount: r.amount === null ? null : Number(r.amount),
  item: r.item,
  loanDate: r.loan_date,
  dueDate: r.due_date,
  done: r.done,
  doneAt: r.done_at,
  createdAt: r.created_at,
});

function errorText(message: string): string {
  if (/check constraint/i.test(message)) return 'Bitte prüfe deine Eingaben.';
  if (/fetch|network|load failed/i.test(message)) return 'Keine Verbindung. Versuch es gleich nochmal.';
  return 'Speichern gerade nicht möglich. Versuch es gleich nochmal.';
}

function createSupabaseLoans(): LoanStore {
  const listeners = new Set<() => void>();
  const finish = (error: { message: string } | null) => {
    if (error) return errorText(error.message);
    listeners.forEach((l) => l());
    return null;
  };
  const table = () => daily().from('loans');
  return {
    async load() {
      const { data, error } = await table().select('id,direction,person,amount,item,loan_date,due_date,done,done_at,created_at').order('created_at');
      return error ? failed('Verliehenes gerade nicht verfügbar.') : ok((data as Row[]).map(toLoan));
    },
    async save({ id, direction, person, amount, item, loanDate, dueDate }) {
      const row = { direction, person, amount, item, loan_date: loanDate, due_date: dueDate };
      const { error } = id ? await table().update(row).eq('id', id) : await table().insert(row);
      return finish(error);
    },
    async setDone(id, done) {
      const { error } = await table().update({ done, done_at: done ? new Date().toISOString() : null }).eq('id', id);
      return finish(error);
    },
    async remove(id) {
      const { error } = await table().delete().eq('id', id);
      return finish(error);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Without login (local demo): kept in memory only. */
export function createMemoryLoans(initial: Loan[] = []): LoanStore {
  let loans = initial;
  let next = 1;
  const listeners = new Set<() => void>();
  const set = (l: Loan[]) => {
    loans = l;
    listeners.forEach((f) => f());
    return null;
  };
  return {
    async load() {
      return ok(loans);
    },
    async save({ id, ...draft }) {
      if (id) return set(loans.map((l) => (l.id === id ? { ...l, ...draft } : l)));
      return set([...loans, { ...draft, id: `neu-${next++}`, done: false, doneAt: null, createdAt: new Date().toISOString() }]);
    },
    async setDone(id, done) {
      return set(loans.map((l) => (l.id === id ? { ...l, done, doneAt: done ? new Date().toISOString() : null } : l)));
    },
    async remove(id) {
      return set(loans.filter((l) => l.id !== id));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Invented examples for "Beispieldaten anzeigen" without login. */
function mockLoans(): Loan[] {
  const base = { done: false, doneAt: null, createdAt: '2026-10-01T08:00:00Z' };
  return [
    { ...base, id: 'l1', direction: 'lent', person: 'Beispiel A', amount: 25, item: null, loanDate: '2026-10-01', dueDate: '2026-10-10' },
    { ...base, id: 'l2', direction: 'borrowed', person: 'Beispiel B', amount: 12.5, item: null, loanDate: '2026-10-05', dueDate: '2026-10-20' },
    { ...base, id: 'l3', direction: 'lent', person: 'Beispiel C', amount: null, item: 'Ladekabel', loanDate: '2026-10-08', dueDate: null },
  ];
}

let store: { key: string; value: LoanStore } | null = null;

export function getLoanStore(): LoanStore {
  const userId = currentSession()?.user.id;
  const key = userId ?? (getSettings().showMockData ? 'mock' : 'memory');
  if (!store || store.key !== key) {
    store = { key, value: userId ? createSupabaseLoans() : createMemoryLoans(key === 'mock' ? mockLoans() : []) };
  }
  return store.value;
}

/** Loads the entries and reloads after every change; a failed refresh keeps the last good list (in memory only). */
export function useLoans(): { block: Block<Loan[]> | undefined; store: LoanStore } {
  const s = getLoanStore();
  const [block, setBlock] = useState<Block<Loan[]>>();
  const [attempt, setAttempt] = useState(0);
  useResync(() => setAttempt((n) => n + 1));
  useEffect(() => {
    let alive = true;
    const load = () => s.load().then((b) => alive && setBlock((old) => (b.status === 'error' && old?.status === 'ok' ? old : b)));
    load();
    const off = s.subscribe(load);
    return () => {
      alive = false;
      off();
    };
  }, [s, attempt]);
  return { block, store: s };
}
