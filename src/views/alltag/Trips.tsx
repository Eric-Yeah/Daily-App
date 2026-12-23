import { useState } from 'preact/hooks';
import { SkeletonCard, StateCard } from '../../components/Block';
import { CalendarCard } from '../../components/CalendarCard';
import { CalendarSuggestions } from '../../components/CalendarSuggestions';
import { ExternalLink } from '../../components/ExternalLink';
import { Field } from '../../components/Field';
import { Header } from '../../components/Header';
import { driveText, GoogleMapsMark, routeProblem, timeText } from '../../components/Trips';
import { hasDrive, leaveTime, mapsUrl, nextArrival, parseTrip, routeKey, upcoming, useRoutes, useTrips, weekdaysText, type RouteResult, type Trip, type TripErrors, type TripStore, type Upcoming } from '../../data/trips';
import { useCalendarState } from '../../data/calendar';
import { today } from '../../data/personal';
import { now as appNow, useNow } from '../../lib/clock';
import { useHolidays } from '../../lib/holidays';
import { formatDayShort, formatTime } from '../../lib/format';
import { currentSession } from '../../lib/auth';
import { useSettings } from '../../lib/settings';
import { isoDate, zonedParts } from '../../lib/time';
import { go } from '../../router';

const HOME = 'alltag/wann-los';
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const DAY_MS = 86_400_000;

/** #/alltag/wann-los, #/alltag/wann-los/neu, #/alltag/wann-los/e/<id> */
export function TripsPage({ path }: { path: string[] }) {
  const { block, store } = useTrips();
  const [first, id] = path;
  if (!block || block.status !== 'ok') {
    return (
      <main class="page">
        <Header dateLine="Routinen und Wege" title="Wann los" />
        {block ? <StateCard message={block.message} error /> : <SkeletonCard height={300} />}
      </main>
    );
  }
  if (first === 'neu') return <TripForm store={store} trips={block.data} />;
  if (first === 'e') {
    const existing = block.data.find((t) => t.id === id);
    if (existing) return <TripForm key={existing.id} store={store} trips={block.data} existing={existing} />;
    return (
      <main class="page">
        <Header dateLine="Wann los" title="Routine" />
        <StateCard message="Diese Routine gibt es nicht (mehr)." />
        <a class="button button--secondary button--wide button--link" href={`#/${HOME}`}>
          Zur Übersicht
        </a>
      </main>
    );
  }
  return <TripsHome store={store} trips={block.data} />;
}

export function dayWord(d: Date, now: Date, timeZone: string): string {
  const iso = (x: Date) => isoDate(zonedParts(x, timeZone));
  if (iso(d) === iso(now)) return 'heute';
  const tomorrow = new Date(Date.parse(`${iso(now)}T12:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  return iso(d) === tomorrow ? 'morgen' : formatDayShort(d, timeZone);
}

function TripsHome({ store, trips }: { store: TripStore; trips: Trip[] }) {
  const { timeZone } = useSettings();
  const now = useNow();
  const calendar = useCalendarState();
  const [asked, setAsked] = useState<string[]>([]); // looked up on tap, for trips further ahead
  const holidays = useHolidays(today(now));
  const next = upcoming(trips, now, timeZone, holidays);
  const over = trips.filter((t) => !nextArrival(t, now, timeZone, holidays));
  const wanted = next.filter((u) => hasDrive(u.trip) && (u.arrival.getTime() - now.getTime() <= DAY_MS || asked.includes(routeKey(u))));
  const routeOf = useRoutes(wanted, store, now);

  return (
    <main class="page">
      <Header dateLine="Routinen und Wege" title="Wann los" />
      <a class="button button--wide button--link" href={`#/${HOME}/neu`}>
        Neue Routine
      </a>
      <CalendarSuggestions />
      {trips.length === 0 && (
        <StateCard message="Trag ein, wann du wo sein musst. Mit Fahrt rechnet Daily mit dem Verkehr aus, wann du los musst. Beides steht 2 Stunden vorher unter „Heute“." />
      )}
      {next.map((u) => (
        <TripRow key={u.trip.id} up={u} route={routeOf(u)} asking={wanted.includes(u)} now={now} timeZone={timeZone} onAsk={() => setAsked([...asked, routeKey(u)])} />
      ))}
      {over.length > 0 && (
        <section class="card">
          <h2>Vorbei</h2>
          <ul class="plain-list position-list">
            {over.map((t) => (
              <li key={t.id}>
                <a class="position-row" href={`#/${HOME}/e/${encodeURIComponent(t.id)}`}>
                  <span class="position-row__main">
                    <span class="position-row__name">{t.title}</span>
                    <span class="position-row__sub">{t.date && formatDayShort(new Date(`${t.date}T00:00:00Z`), 'UTC')}</span>
                  </span>
                  <span class="link-strong">Bearbeiten</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {currentSession() && <CalendarCard state={calendar} timeZone={timeZone} />}
      <a class="button button--secondary button--wide button--link" href="#/alltag">
        Zum Alltag
      </a>
      <p class="disclaimer">
        Die Fahrzeiten kommen von Google Maps. Dafür gehen Start, Ziel und Uhrzeit an Google, sonst nichts über dich. Es gelten die{' '}
        <ExternalLink href="https://maps.google.com/help/terms_maps/">Nutzungsbedingungen</ExternalLink> und die{' '}
        <ExternalLink href="https://policies.google.com/privacy">Datenschutzerklärung</ExternalLink> von Google.
      </p>
    </main>
  );
}

function TripRow({ up, route, asking, now, timeZone, onAsk }: { up: Upcoming; route?: RouteResult; asking: boolean; now: Date; timeZone: string; onAsk: () => void }) {
  const { trip, arrival } = up;
  const day = dayWord(arrival, now, timeZone);
  const leave = route?.status === 'ok' ? leaveTime(up, route) : null;
  const far = leave !== null && leave.getTime() - now.getTime() > 2 * 3_600_000;
  return (
    <section class="card gap-8">
      <div class="card-head">
        <h2>{trip.title}</h2>
        <a class="link-strong link-strong--tap" href={`#/${HOME}/e/${encodeURIComponent(trip.id)}`} aria-label={`${trip.title} bearbeiten`}>
          Bearbeiten
        </a>
      </div>
      <p class="card-sub">
        {trip.date ? formatDayShort(arrival, timeZone) : weekdaysText(trip.weekdays)}
        {hasDrive(trip) ? `, da sein um ${trip.arriveAt}, ${trip.bufferMin} Min. Puffer` : `, ${timeText(trip)}`}
        {trip.endsOn ? `, bis ${formatDayShort(new Date(`${trip.endsOn}T00:00:00Z`), 'UTC')}` : ''}
        {trip.schoolOnly ? ', nicht in den Ferien' : ''}
      </p>
      {!hasDrive(trip) ? (
        <p class="block-state">Nächstes Mal {day}.</p>
      ) : leave && route?.status === 'ok' ? (
        <div class="trip">
          <span class="trip__leave">{leave > now ? `${day === 'heute' ? 'Heute' : day === 'morgen' ? 'Morgen' : day} los um ${formatTime(leave, timeZone)}` : 'Jetzt los'}</span>
          <span class="trip__drive">
            {driveText(route)}
            {far ? ' (Prognose)' : ''}
          </span>
          {route.approx && <span class="form-error">Google hat eine Adresse nur ungefähr gefunden. Trag am besten Straße, Hausnummer und Ort ein.</span>}
          <span class="hero__foot">
            <ExternalLink href={mapsUrl(trip)}>Navigation starten ↗</ExternalLink>
            <GoogleMapsMark />
          </span>
        </div>
      ) : route ? (
        <p class="block-state">{routeProblem(route)}</p>
      ) : asking ? (
        <p class="block-state">Fahrzeit wird geladen …</p>
      ) : (
        <button class="button button--secondary" type="button" onClick={onAsk}>
          Fahrzeit für {day} anzeigen
        </button>
      )}
    </section>
  );
}

function TripForm({ store, trips, existing }: { store: TripStore; trips: Trip[]; existing?: Trip }) {
  const day = today(appNow());
  const [title, setTitle] = useState(existing?.title ?? '');
  const [origin, setOrigin] = useState(existing?.origin || trips.findLast((t) => t.origin)?.origin || ''); // mostly the same start
  const [destination, setDestination] = useState(existing?.destination ?? '');
  const [drive, setDrive] = useState(existing ? hasDrive(existing) : true);
  const [until, setUntil] = useState(existing?.until ?? '');
  const [schoolOnly, setSchoolOnly] = useState(existing?.schoolOnly ?? false);
  const [arriveAt, setArriveAt] = useState(existing?.arriveAt ?? '');
  const [kind, setKind] = useState<'weekly' | 'once'>(existing?.date ? 'once' : 'weekly');
  const [weekdays, setWeekdays] = useState(existing?.weekdays ?? []);
  const [date, setDate] = useState(existing?.date ?? day);
  const [buffer, setBuffer] = useState(String(existing?.bufferMin ?? 10));
  const [errors, setErrors] = useState<TripErrors>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    const { draft, errors: found } = parseTrip({ title, origin, destination, drive, arriveAt, until, schoolOnly, kind, weekdays, date, buffer }, day);
    setErrors(found ?? {});
    if (!draft) return;
    setBusy(true);
    const err = await store.save({ ...draft, id: existing?.id });
    setBusy(false);
    if (err) setErrors({ form: err });
    else go(HOME);
  };
  const del = async () => {
    if (!existing || !confirm(`„${existing.title}“ wirklich löschen? Sie verschwindet auch aus dem Kalender „Events“. Das lässt sich nicht rückgängig machen.`)) return;
    const err = await store.remove(existing.id);
    if (err) setErrors({ form: err });
    else go(HOME);
  };
  const toggle = (n: number) => setWeekdays(weekdays.includes(n) ? weekdays.filter((d) => d !== n) : [...weekdays, n]);

  return (
    <form class="page" onSubmit={submit} noValidate>
      <Header dateLine="Wann los" title={existing ? 'Routine bearbeiten' : 'Neue Routine'} />
      <section class="card">
        <Field label="Name" error={errors.title}>
          <input class="input" value={title} maxLength={60} autocomplete="off" placeholder="z. B. Schule" onInput={(e) => setTitle(e.currentTarget.value)} />
        </Field>
        <div class="segmented segmented--2" role="group" aria-label="Fahrt">
          <button type="button" aria-pressed={drive} onClick={() => setDrive(true)}>
            Mit Fahrt
          </button>
          <button type="button" aria-pressed={!drive} onClick={() => setDrive(false)}>
            Ohne Fahrt
          </button>
        </div>
        {drive && (
          <>
            <Field label="Start" error={errors.origin}>
              <input class="input" value={origin} maxLength={200} autocomplete="off" placeholder="Straße, Hausnummer, Ort" onInput={(e) => setOrigin(e.currentTarget.value)} />
            </Field>
            <Field label="Ziel" error={errors.destination}>
              <input class="input" value={destination} maxLength={200} autocomplete="off" placeholder="Straße, Hausnummer, Ort" onInput={(e) => setDestination(e.currentTarget.value)} />
            </Field>
          </>
        )}
        <div class="field-row field-row--top">
          <Field label={drive ? 'Da sein um' : 'Beginn'} error={errors.arriveAt}>
            <input class="input" type="time" value={arriveAt} onInput={(e) => setArriveAt(e.currentTarget.value)} />
          </Field>
          <Field label="Bis (optional)" error={errors.until}>
            <input class="input" type="time" value={until} onInput={(e) => setUntil(e.currentTarget.value)} />
          </Field>
        </div>
        {drive && (
          <Field label="Puffer in Minuten" error={errors.buffer}>
            <input class="input" inputMode="numeric" maxLength={3} value={buffer} onInput={(e) => setBuffer(e.currentTarget.value)} />
          </Field>
        )}
        <div class="segmented segmented--2" role="group" aria-label="Wie oft">
          <button type="button" aria-pressed={kind === 'weekly'} onClick={() => setKind('weekly')}>
            Jede Woche
          </button>
          <button type="button" aria-pressed={kind === 'once'} onClick={() => setKind('once')}>
            Einmal
          </button>
        </div>
        {kind === 'weekly' ? (
          <div class="field">
            <div class="weekdays" role="group" aria-label="Wochentage">
              {DAYS.map((name, i) => (
                <button key={name} type="button" aria-pressed={weekdays.includes(i + 1)} onClick={() => toggle(i + 1)}>
                  {name}
                </button>
              ))}
            </div>
            {errors.weekdays && <span class="form-error">{errors.weekdays}</span>}
          </div>
        ) : (
          <Field label="Datum" error={errors.date}>
            <input class="input" type="date" min={day} value={date} onInput={(e) => setDate(e.currentTarget.value)} />
          </Field>
        )}
        {kind === 'weekly' && (
          <label class="setting">
            <span>
              Gehört zur Schule
              <span class="setting__hint">Fällt in den Ferien von selbst aus.</span>
            </span>
            <input type="checkbox" checked={schoolOnly} onChange={(e) => setSchoolOnly(e.currentTarget.checked)} />
          </label>
        )}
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
          Routine löschen
        </button>
      )}
    </form>
  );
}
