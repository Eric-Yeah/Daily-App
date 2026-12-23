import { runCalendarSync, type CalendarState } from '../data/calendar';
import { formatTime } from '../lib/format';

const PROBLEMS = {
  no_calendar: 'Kein iCloud-Kalender „Events“ gefunden. Er muss in der Kalender-App unter iCloud liegen.',
  auth: 'Apple lehnt die Anmeldung ab. Prüf Apple-ID und app-spezifisches Passwort in Supabase.',
  error: 'Der Abgleich ist gerade nicht möglich.',
};

/** State of the sync with the iCloud calendar, on "Wann los". */
export function CalendarCard({ state, timeZone }: { state: CalendarState; timeZone: string }) {
  const { answer, busy, at } = state;
  return (
    <section class="card gap-8">
      <h2>Apple Kalender</h2>
      {!answer ? (
        <p class="block-state">{busy ? 'Wird abgeglichen …' : 'Noch nicht abgeglichen.'}</p>
      ) : answer.status === 'ok' ? (
        <>
          <p class="card-sub">
            {busy ? 'Wird abgeglichen …' : `Abgeglichen um ${formatTime(new Date(at!), timeZone)}.`} Neue Termine aus „Events“ bestätigst du, eigene Routinen stehen dort von selbst.
          </p>
          {answer.emptyCalendar && <p class="form-error">Der Kalender ist leer. Zur Sicherheit wurde hier nichts gelöscht.</p>}
          {answer.skipped.length > 0 && <p class="block-state">Nicht übernommen: {answer.skipped.map((s) => `${s.title} (${s.reason})`).join(', ')}</p>}
        </>
      ) : answer.status === 'not_set_up' ? (
        <>
          <p class="card-sub">Noch nicht eingerichtet:</p>
          <ol class="plain-list">
            <li>1. Prüfen, dass dein Kalender „Events“ in der Kalender-App unter iCloud liegt.</li>
            <li>2. Auf account.apple.com ein app-spezifisches Passwort erstellen.</li>
            <li>3. In Supabase unter Edge Functions → Secrets DAILY_ICLOUD_USER (deine Apple-ID) und DAILY_ICLOUD_APP_PASSWORD eintragen.</li>
          </ol>
        </>
      ) : (
        <p class="form-error">{PROBLEMS[answer.status]}</p>
      )}
      <button class="button button--secondary" type="button" disabled={busy} onClick={() => void runCalendarSync(true)}>
        Jetzt abgleichen
      </button>
    </section>
  );
}
