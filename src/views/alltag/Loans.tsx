import { useState } from 'preact/hooks';
import { SkeletonCard, StateCard } from '../../components/Block';
import { Field } from '../../components/Field';
import { Header } from '../../components/Header';
import { LoanRow, LoanTotals, useOpenLoans } from '../../components/Loans';
import { parseLoan, sortDone, useLoans, type Direction, type Loan, type LoanErrors, type LoanStore } from '../../data/loans';
import { today } from '../../data/personal';
import { now } from '../../lib/clock';
import { formatInputNumber } from '../../lib/format';
import { go } from '../../router';

const HOME = 'alltag/verliehen';

/** #/alltag/verliehen, #/alltag/verliehen/neu, #/alltag/verliehen/e/<id> */
export function LoansPage({ path }: { path: string[] }) {
  const { block, store } = useLoans();
  const [first, id] = path;
  const isForm = first === 'neu' || first === 'e';

  if (!block || block.status !== 'ok') {
    return (
      <main class="page">
        <Header dateLine="Nur für dich, nicht für die KI" title="Verliehen und geschuldet" />
        {block ? <StateCard message={block.message} error /> : <SkeletonCard height={300} />}
      </main>
    );
  }
  if (!isForm) return <LoansHome loans={block.data} store={store} />;
  const existing = first === 'e' ? block.data.find((l) => l.id === id) : undefined;
  if (first === 'e' && !existing) {
    return (
      <main class="page">
        <Header dateLine="Verliehen und geschuldet" title="Eintrag" />
        <StateCard message="Diesen Eintrag gibt es nicht (mehr)." />
        <a class="button button--secondary button--wide button--link" href={`#/${HOME}`}>
          Zur Übersicht
        </a>
      </main>
    );
  }
  return <LoanForm key={existing?.id ?? 'neu'} existing={existing} store={store} />;
}

function LoansHome({ loans, store }: { loans: Loan[]; store: LoanStore }) {
  const { listed, setDone, error } = useOpenLoans(loans, store);
  const [showDone, setShowDone] = useState(false);
  const day = today(now());
  const justTicked = new Set(listed.map((l) => l.id));
  const done = sortDone(loans).filter((l) => !justTicked.has(l.id));

  return (
    <main class="page">
      <Header dateLine="Nur für dich, nicht für die KI" title="Verliehen und geschuldet" />
      <a class="button button--wide button--link" href={`#/${HOME}/neu`}>
        Neuer Eintrag
      </a>
      <section class="card" aria-labelledby="loans-open">
        <h2 class="loan-title" id="loans-open">
          Offen
        </h2>
        {listed.length === 0 && <p class="block-state">Gerade ist nichts offen.</p>}
        <LoanTotals loans={listed} />
        {listed.length > 0 && (
          <ul class="plain-list loan-list">
            {listed.map((l) => (
              <LoanRow key={l.id} loan={l} day={day} editable onDone={(v) => setDone(l.id, v)} />
            ))}
          </ul>
        )}
        {error && (
          <p class="form-error" role="alert">
            {error}
          </p>
        )}
      </section>
      {done.length > 0 && (
        <button class="link-button" type="button" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
          {showDone ? 'Erledigte ausblenden' : `Erledigte anzeigen (${done.length})`}
        </button>
      )}
      {showDone && done.length > 0 && (
        <section class="card" aria-labelledby="loans-done">
          <h2 class="loan-title" id="loans-done">
            Erledigt
          </h2>
          <ul class="plain-list loan-list">
            {done.map((l) => (
              <LoanRow key={l.id} loan={l} day={day} onDone={(v) => setDone(l.id, v)} />
            ))}
          </ul>
        </section>
      )}
      <a class="button button--secondary button--wide button--link" href="#/alltag">
        Zum Alltag
      </a>
    </main>
  );
}

function LoanForm({ existing, store }: { existing?: Loan; store: LoanStore }) {
  const [direction, setDirection] = useState<Direction>(existing?.direction ?? 'lent');
  const [person, setPerson] = useState(existing?.person ?? '');
  const [kind, setKind] = useState<'money' | 'item'>(existing?.item ? 'item' : 'money');
  const [amount, setAmount] = useState(formatInputNumber(existing?.amount));
  const [item, setItem] = useState(existing?.item ?? '');
  const [loanDate, setLoanDate] = useState(existing?.loanDate ?? today(now()));
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? '');
  const [errors, setErrors] = useState<LoanErrors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    const { draft, errors: found } = parseLoan({ direction, person, kind, amount, item, loanDate, dueDate });
    setErrors(found ?? {});
    if (!draft) return;
    setBusy(true);
    const err = await store.save({ ...draft, id: existing?.id });
    setBusy(false);
    if (err) setErrors({ form: err });
    else go(HOME);
  };

  const del = async () => {
    if (!existing || !confirm(`Eintrag für „${existing.person}“ wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
    const err = await store.remove(existing.id);
    if (err) setErrors({ form: err });
    else go(HOME);
  };

  return (
    <form class="page" onSubmit={submit} noValidate>
      <Header dateLine="Verliehen und geschuldet" title={existing ? 'Eintrag bearbeiten' : 'Neuer Eintrag'} />
      <section class="card">
        <Choice label="Richtung" value={direction} onChange={setDirection} options={[['lent', 'Verliehen'], ['borrowed', 'Geliehen']]} />
        <Field label="Person" error={errors.person}>
          <input class="input" value={person} maxLength={60} autocomplete="off" placeholder="Name" onInput={(e) => setPerson(e.currentTarget.value)} />
        </Field>
        <Choice label="Betrag oder Gegenstand" value={kind} onChange={setKind} options={[['money', 'Betrag'], ['item', 'Gegenstand']]} />
        {kind === 'money' ? (
          <Field key="money" label="Betrag in €" error={errors.amount}>
            <input class="input" inputMode="decimal" value={amount} maxLength={12} placeholder="12,50" onInput={(e) => setAmount(e.currentTarget.value)} />
          </Field>
        ) : (
          <Field key="item" label="Gegenstand" error={errors.item}>
            <input class="input" value={item} maxLength={120} placeholder="z. B. Ladekabel" onInput={(e) => setItem(e.currentTarget.value)} />
          </Field>
        )}
        <div class="field-row field-row--top">
          <Field label="Datum" error={errors.loanDate}>
            <input class="input" type="date" value={loanDate} onInput={(e) => setLoanDate(e.currentTarget.value)} />
          </Field>
          <Field label="Zurück bis (optional)" error={errors.dueDate}>
            <input class="input" type="date" value={dueDate} onInput={(e) => setDueDate(e.currentTarget.value)} />
          </Field>
        </div>
      </section>
      {errors.form && (
        <p class="form-error" role="alert">
          {errors.form}
        </p>
      )}
      <div class="actions actions--2">
        <a class="button button--secondary" href={`#/${HOME}`}>
          Abbrechen
        </a>
        <button class="button" type="submit" disabled={busy}>
          {busy ? 'Speichern …' : 'Speichern'}
        </button>
      </div>
      {existing && (
        <button class="link-button link-button--danger" type="button" onClick={del}>
          Eintrag löschen
        </button>
      )}
    </form>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div class="segmented segmented--2" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}
