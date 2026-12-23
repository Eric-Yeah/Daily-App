import { describe, expect, it } from 'vitest';
import { createMemoryLoans, isDueSoon, isOverdue, loanStatus, loanTotals, parseLoan, sortDone, sortLoans, type Loan, type LoanInput } from './loans';

const TODAY = '2026-10-12';
const loan = (id: string, over: Partial<Loan> = {}): Loan => ({
  id,
  direction: 'lent',
  person: 'Beispielperson',
  amount: 10,
  item: null,
  loanDate: '2026-10-01',
  dueDate: null,
  done: false,
  doneAt: null,
  createdAt: '2026-10-01T08:00:00Z',
  ...over,
});

describe('loans', () => {
  it('sorts by due date, entries without one last', () => {
    const list = [loan('ohne'), loan('spaet', { dueDate: '2026-11-01' }), loan('ueberfaellig', { dueDate: '2026-10-05' })];
    expect(sortLoans(list).map((l) => l.id)).toEqual(['ueberfaellig', 'spaet', 'ohne']);
  });

  it('is overdue only after the due date', () => {
    expect(isOverdue({ dueDate: '2026-10-11' }, TODAY)).toBe(true);
    expect(isOverdue({ dueDate: TODAY }, TODAY)).toBe(false);
    expect(isOverdue({ dueDate: null }, TODAY)).toBe(false);
  });

  it('adds up open money per direction, without things and done entries', () => {
    const list = [
      loan('a', { amount: 0.1 }),
      loan('b', { amount: 0.2 }),
      loan('c', { amount: 5, direction: 'borrowed' }),
      loan('d', { amount: 99, done: true }),
      loan('e', { amount: null, item: 'Buch' }),
    ];
    expect(loanTotals(list)).toEqual({ lent: 0.3, borrowed: 5 });
    expect(loanTotals([loan('e', { amount: null, item: 'Buch' })])).toBeNull();
  });

  it('describes the state', () => {
    const status = (l: Loan, day: string) => loanStatus(l, day).replace(/\u00a0/g, ' ');
    expect(status(loan('a', { dueDate: '2026-10-10' }), TODAY)).toBe('verliehen · überfällig seit Sa., 10. Okt.');
    expect(status(loan('a', { dueDate: TODAY }), TODAY)).toBe('verliehen · heute zurück');
    expect(status(loan('a', { dueDate: '2027-01-05', direction: 'borrowed' }), TODAY)).toBe('geliehen · zurück bis Di., 5. Jan. 2027');
    expect(status(loan('a'), TODAY)).toBe('verliehen am Do., 1. Okt.');
  });

  it('lists the most recently finished entry first', () => {
    const list = [loan('a', { done: true, doneAt: '2026-10-02T08:00:00Z' }), loan('b', { done: true, doneAt: '2026-10-03T08:00:00Z' }), loan('c')];
    expect(sortDone(list).map((l) => l.id)).toEqual(['b', 'a']);
  });
});

describe('parseLoan', () => {
  const input: LoanInput = { direction: 'lent', person: ' Beispielperson ', kind: 'money', amount: '12,50', item: '', loanDate: TODAY, dueDate: '' };

  it('accepts money or a thing, never both', () => {
    expect(parseLoan(input).draft).toMatchObject({ person: 'Beispielperson', amount: 12.5, item: null, dueDate: null });
    expect(parseLoan({ ...input, kind: 'item', item: 'Buch' }).draft).toMatchObject({ amount: null, item: 'Buch' });
  });

  it('names the wrong field', () => {
    expect(parseLoan({ ...input, person: ' ' }).errors).toHaveProperty('person');
    for (const amount of ['', '0', '-5', 'abc', '1,234']) expect(parseLoan({ ...input, amount }).errors).toHaveProperty('amount');
    expect(parseLoan({ ...input, kind: 'item' }).errors).toHaveProperty('item');
    expect(parseLoan({ ...input, loanDate: '' }).errors).toHaveProperty('loanDate');
    expect(parseLoan({ ...input, dueDate: '2026-10-11' }).errors).toHaveProperty('dueDate');
    expect(parseLoan({ ...input, dueDate: TODAY }).errors).toBeNull();
  });
});

describe('memory store', () => {
  it('adds, finishes, reopens, edits and removes', async () => {
    const s = createMemoryLoans();
    const list = async () => {
      const b = await s.load();
      return b.status === 'ok' ? b.data : [];
    };
    const { draft } = parseLoan({ direction: 'lent', person: 'A', kind: 'money', amount: '5', item: '', loanDate: TODAY, dueDate: '' });
    await s.save(draft!);
    const [{ id }] = await list();
    await s.setDone(id, true);
    expect((await list())[0]).toMatchObject({ done: true });
    await s.setDone(id, false);
    await s.save({ ...draft!, id, person: 'B' });
    expect(await list()).toMatchObject([{ id, person: 'B', done: false, doneAt: null }]);
    await s.remove(id);
    expect(await list()).toEqual([]);
  });
});

describe('isDueSoon', () => {
  it('is for overdue entries and those due within three days', () => {
    const due = (dueDate: string | null) => isDueSoon({ dueDate }, '2026-10-30');
    expect(['2026-10-01', '2026-10-30', '2026-11-02', '2026-11-03', null].map(due)).toEqual([true, true, true, false, false]);
  });
});
