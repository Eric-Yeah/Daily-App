import { useState } from 'preact/hooks';
import { runCalendarSync, useCalendarState, type Suggestion } from '../data/calendar';
import { weekdaysText } from '../data/trips';
import { formatDayShort } from '../lib/format';
import { Field } from './Field';
import { timeText } from './Trips';

const day = (iso: string) => formatDayShort(new Date(`${iso}T00:00:00Z`), 'UTC');

/** "Sa., 26. Dez., 15:00 bis 16:00 Uhr" or "Di, Do, 18:30 Uhr, bis …" */
export function suggestionWhen(s: Suggestion): string {
  const time = timeText({ arriveAt: s.from, until: s.to });
  if (s.date) return `${day(s.date)}, ${time}`;
  return [`Jede Woche ${weekdaysText(s.weekdays)}`, time, s.startsOn && `ab ${day(s.startsOn)}`, s.endsOn && `bis ${day(s.endsOn)}`].filter(Boolean).join(', ');
}

function SuggestionCard({ item, usualStart }: { item: Suggestion; usualStart: string }) {
  const [place, setPlace] = useState(item.place);
  const [start, setStart] = useState(usualStart);
  const [school, setSchool] = useState(false);
  const [sent, setSent] = useState(false);
  const decide = (accept: boolean) => {
    setSent(true);
    void runCalendarSync(true, { href: item.href, accept, place: place.trim(), origin: start.trim(), schoolOnly: school });
  };
  return (
    <section class="card gap-8" aria-label={`Neuer Termin: ${item.title}`}>
      <p class="card-sub">Neuer Termin in „Events“</p>
      <h2>{item.title}</h2>
      <p class="card-sub">{suggestionWhen(item)}</p>
      <Field label="Ort oder Adresse (optional)">
        <input class="input" value={place} maxLength={200} autocomplete="off" placeholder="Straße, Hausnummer, Ort" onInput={(e) => setPlace(e.currentTarget.value)} />
      </Field>
      {place.trim() !== '' && (
        <Field label="Start, für die Fahrzeit">
          <input class="input" value={start} maxLength={200} autocomplete="off" placeholder="Leer lassen: ohne Fahrt" onInput={(e) => setStart(e.currentTarget.value)} />
        </Field>
      )}
      {!item.date && (
        <label class="setting">
          <span>
            Gehört zur Schule
            <span class="setting__hint">Fällt in den Ferien von selbst aus.</span>
          </span>
          <input type="checkbox" checked={school} onChange={(e) => setSchool(e.currentTarget.checked)} />
        </label>
      )}
      <div class="actions actions--2">
        <button class="button button--secondary" type="button" disabled={sent} onClick={() => decide(false)}>
          Ablehnen
        </button>
        <button class="button" type="button" disabled={sent} onClick={() => decide(true)}>
          Bestätigen
        </button>
      </div>
    </section>
  );
}

/** New events of the calendar, waiting for a yes or no. `limit` keeps "Heute" short. */
export function CalendarSuggestions({ limit }: { limit?: number }) {
  const { answer } = useCalendarState();
  if (answer?.status !== 'ok') return null;
  const shown = answer.pending.slice(0, limit);
  const more = answer.pending.length - shown.length;
  return (
    <>
      {shown.map((s) => (
        <SuggestionCard key={s.href} item={s} usualStart={answer.usualStart} />
      ))}
      {more > 0 && (
        <a class="button button--secondary button--wide button--link" href="#/alltag/wann-los">
          {more === 1 ? 'Noch ein neuer Termin' : `Noch ${more} neue Termine`}
        </a>
      )}
    </>
  );
}
