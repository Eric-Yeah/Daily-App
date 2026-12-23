import { useEffect, useRef, useState } from 'preact/hooks';
import { today } from '../data/personal';
import { isDueSoon, isOverdue, loanStatus, loanTotals, sortLoans, useLoans, type Loan, type LoanStore } from '../data/loans';
import { now } from '../lib/clock';
import { Euro } from './Euro';

/** How long a ticked entry stays in the list with "Rückgängig". */
export const UNDO_MS = 5000;
const MAX_ON_CARD = 4;

/**
 * Ticking an entry off saves at once; the row stays for a few seconds so a slip can be undone.
 * Returns the entries to list (open ones plus the ones just ticked) and the action.
 */
export function useOpenLoans(loans: Loan[], store: LoanStore) {
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState('');
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach((t) => clearTimeout(t));
  }, []);

  const forget = (id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setRecent((r) => r.filter((x) => x !== id));
  };

  const setDone = async (id: string, done: boolean) => {
    setError('');
    forget(id);
    if (done) {
      setRecent((r) => [...r, id]);
      timers.current.set(id, setTimeout(() => forget(id), UNDO_MS));
    }
    const err = await store.setDone(id, done);
    if (err) {
      forget(id);
      setError(err);
    }
  };

  return { listed: sortLoans(loans.filter((l) => !l.done || recent.includes(l.id))), setDone, error };
}

/** The two sums; hidden when only things (no money) are open. */
export function LoanTotals({ loans }: { loans: Loan[] }) {
  const totals = loanTotals(loans);
  if (!totals) return null;
  return (
    <div class="loan-totals">
      <div class="loan-total">
        <span class="loan-total__label">Du bekommst</span>
        <span class="loan-total__value pos">
          <Euro value={totals.lent} decimals={2} />
        </span>
      </div>
      <div class="loan-total">
        <span class="loan-total__label">Du schuldest</span>
        <span class="loan-total__value neg">
          <Euro value={totals.borrowed} decimals={2} />
        </span>
      </div>
    </div>
  );
}

export function LoanRow({ loan, day, editable, onDone }: { loan: Loan; day: string; editable?: boolean; onDone: (done: boolean) => void }) {
  const late = !loan.done && isOverdue(loan, day);
  return (
    <li class={`loan${loan.done ? ' loan--done' : ''}`}>
      <label class="loan__main">
        <input type="checkbox" checked={loan.done} aria-label={`${loan.person}: erledigt`} onChange={(e) => onDone(e.currentTarget.checked)} />
        <span class="loan__text">
          <span class="loan__person">{loan.person}</span>
          <span class={`loan__status${late ? ' neg' : ''}`}>{loanStatus(loan, day)}</span>
        </span>
      </label>
      <span class="loan__side">
        {loan.amount !== null ? (
          <span class="loan__amount">
            <Euro value={loan.amount} decimals={2} />
          </span>
        ) : (
          <span class="loan__item">{loan.item}</span>
        )}
        {loan.done ? (
          <button class="loan__action" type="button" onClick={() => onDone(false)}>
            Rückgängig
          </button>
        ) : (
          editable && (
            <a class="loan__action" href={`#/alltag/verliehen/e/${encodeURIComponent(loan.id)}`} aria-label={`${loan.person} bearbeiten`}>
              Bearbeiten
            </a>
          )
        )}
      </span>
    </li>
  );
}

/** Card on "Heute": only entries that are overdue or due soon. Never part of the read-aloud text. */
export function LoanCard() {
  const { block, store } = useLoans();
  const day = today(now());
  const all = block?.status === 'ok' ? block.data : [];
  const { listed, setDone, error } = useOpenLoans(all.filter((l) => isDueSoon(l, day)), store);
  if (!listed.length) return null;
  const more = listed.length - MAX_ON_CARD;
  return (
    <section class="card" aria-labelledby="loans-title">
      <h2 class="loan-title" id="loans-title">
        Verliehen und geschuldet
      </h2>
      <ul class="plain-list loan-list">
        {listed.slice(0, MAX_ON_CARD).map((l) => (
          <LoanRow key={l.id} loan={l} day={day} onDone={(done) => setDone(l.id, done)} />
        ))}
      </ul>
      {error && (
        <p class="form-error" role="alert">
          {error}
        </p>
      )}
      <div class="actions actions--2">
        <a class="button button--secondary" href="#/alltag/verliehen">
          {more > 0 ? `${more} weitere ansehen` : 'Alle ansehen'}
        </a>
        <a class="button button--secondary" href="#/alltag/verliehen/neu">
          Neuer Eintrag
        </a>
      </div>
    </section>
  );
}
