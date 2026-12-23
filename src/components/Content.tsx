import { useEffect, useState } from 'preact/hooks';
import type { Block, DayNoteStore, Task, TaskStore, Training } from '../data/types';
import { useResync } from '../lib/resync';
import { InlineState } from './Block';
import { ExternalLink } from './ExternalLink';

export function TrainingCard({ training }: { training: Training }) {
  const t = training;
  const stateClass = { today: ' week__circle--today', planned: ' week__circle--planned', free: '' } as const;
  return (
    <section class="card">
      <div class="card-head">
        <h2>Training</h2>
        <span class="note">aus Overload</span>
      </div>
      <div class="training-main">
        <div class="training-main__left">
          <span class="training-day">{t.dayTitle}</span>
          <span class="card-sub">
            {t.weekLabel}
            {t.plannedTime ? ` · geplant ${t.plannedTime}` : ''}
          </span>
        </div>
        <div class="training-main__right">
          <span class="training-score">{t.lastWeekValue}</span>
          <span class="note">{t.lastWeekLabel}</span>
        </div>
      </div>
      <ol class="week" aria-label="Trainingswoche">
        {t.week.map((d, i) => (
          <li key={i} class="week__day">
            <span class={`week__circle${stateClass[d.state]}`} aria-current={d.state === 'today' ? 'date' : undefined}>
              {d.label}
            </span>
            <span class="week__plan">{d.plan}</span>
          </li>
        ))}
      </ol>
      <div class="stats">
        <div class="stat">
          <span class="stat__label">Streak</span>
          <span class="stat__value">{t.streakWeeks} Wo.</span>
          <span class="stat__sub">in Folge</span>
        </div>
        <div class="stat">
          <span class="stat__label">Diese Woche</span>
          <span class="stat__value">
            {t.thisWeek.planned === null ? t.thisWeek.done : `${t.thisWeek.done} / ${t.thisWeek.planned}`}
          </span>
          <span class="stat__sub">Einheiten</span>
        </div>
        <div class="stat">
          <span class="stat__label">Zuletzt</span>
          <span class="stat__value">{t.last?.name ?? '—'}</span>
          <span class="stat__sub">{t.last?.day ?? ''}</span>
        </div>
      </div>
      <ExternalLink href={t.url}>In Overload öffnen ↗</ExternalLink>
    </section>
  );
}

export function useTasks(store: TaskStore): Block<Task[]> | undefined {
  const [block, setBlock] = useState<Block<Task[]>>();
  const [attempt, setAttempt] = useState(0);
  // Tasks added on another device show up when this window gets focus again.
  useResync(() => setAttempt((n) => n + 1));
  useEffect(() => {
    let alive = true;
    const load = () => store.list().then((b) => alive && setBlock(b));
    load();
    const unsubscribe = store.subscribe(load);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [store, attempt]);
  return block;
}

/** "Heute erledigen": checkboxes plus "Aufgabe hinzufügen". */
export function TaskCard({ store }: { store: TaskStore }) {
  const block = useTasks(store);
  const [draft, setDraft] = useState('');
  const submit = async (e: Event) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    await store.add(title);
  };
  return (
    <section class="card gap-12">
      <h2>Heute erledigen</h2>
      {block?.status === 'ok' ? (
        block.data.map((t) => (
          <label key={t.id} class="check">
            <input type="checkbox" checked={t.done} onChange={(e) => store.toggle(t.id, e.currentTarget.checked)} />
            {t.title}
          </label>
        ))
      ) : block ? (
        <InlineState block={block} />
      ) : null}
      <form class="input-row" onSubmit={submit}>
        <input
          class="input"
          type="text"
          placeholder="Aufgabe hinzufügen"
          aria-label="Aufgabe hinzufügen"
          value={draft}
          maxLength={200}
          enterKeyHint="done"
          onInput={(e) => setDraft(e.currentTarget.value)}
        />
        <button class="button" type="submit" disabled={block?.status !== 'ok'}>
          Neu
        </button>
      </form>
    </section>
  );
}

/** "Tag abschließen": training done, today's tasks, one line about the day. */
export function CloseDayCard({
  store,
  notes,
  day,
  training,
}: {
  store: TaskStore;
  notes: DayNoteStore;
  day: string;
  training: Block<{ label: string; done: boolean }>;
}) {
  const block = useTasks(store);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    let alive = true;
    notes.get(day).then((b) => alive && b.status === 'ok' && setNote(b.data));
    return () => {
      alive = false;
    };
  }, [notes, day]);

  const save = async (e: Event) => {
    e.preventDefault();
    setStatus('saving');
    setStatus((await notes.set(day, note.trim())) ? 'saved' : 'error');
  };

  return (
    <section class="card gap-12">
      <h2>Tag abschließen</h2>
      {training.status === 'ok' && (
        <label class="check">
          <input type="checkbox" checked={training.data.done} disabled />
          {training.data.label}
        </label>
      )}
      {block?.status === 'ok' &&
        block.data.map((t) => (
          <label key={t.id} class="check">
            <input type="checkbox" checked={t.done} onChange={(e) => store.toggle(t.id, e.currentTarget.checked)} />
            {t.done ? t.title : `${t.title}, rutscht auf morgen`}
          </label>
        ))}
      <form class="input-row" onSubmit={save}>
        <input
          class="input"
          type="text"
          placeholder="Eine Zeile zum Tag"
          aria-label="Eine Zeile zum Tag"
          value={note}
          maxLength={280}
          onInput={(e) => {
            setNote(e.currentTarget.value);
            setStatus('idle');
          }}
        />
        <button class="button" type="submit" disabled={status === 'saving'}>
          Speichern
        </button>
      </form>
      {status === 'saved' && (
        <p class="saved-note" role="status">
          Gespeichert.
        </p>
      )}
      {status === 'error' && (
        <p class="saved-note block-state--error" role="alert">
          Speichern gerade nicht möglich. Versuch es gleich nochmal.
        </p>
      )}
    </section>
  );
}
