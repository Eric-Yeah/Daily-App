import type { ComponentChildren } from 'preact';
import { delayMin, leaveTime, mapsUrl, type Drive, type RouteResult, type Upcoming } from '../data/trips';
import { formatDuration, formatNumber, formatTime } from '../lib/format';
import { ExternalLink } from './ExternalLink';

/** Google asks for its name next to every travel time, unchanged and untranslated. */
export function GoogleMapsMark() {
  return (
    <span class="gmaps" translate={false}>
      Google Maps
    </span>
  );
}

const PROBLEM: Record<Exclude<RouteResult['status'], 'ok'>, string> = {
  no_key: 'Die Fahrzeit ist noch nicht eingerichtet.',
  budget: 'Das kostenlose Kontingent für diesen Monat ist aufgebraucht. Google Maps selbst kannst du weiter öffnen.',
  no_route: 'Google findet keine Strecke. Prüfe Start und Ziel.',
  error: 'Die Fahrzeit ist gerade nicht verfügbar.',
};
export const routeProblem = (r: RouteResult): string => (r.status === 'ok' ? '' : PROBLEM[r.status]);

/** "24 Min., 18 km, 6 Min. länger als sonst" */
export function driveText(d: Drive): string {
  const km = d.meters / 1000;
  const late = delayMin(d);
  return [formatDuration(d.durationSec / 60), `${formatNumber(km, km < 10 ? 1 : 0)} km`, late ? `${late} Min. länger als sonst` : ''].filter(Boolean).join(', ');
}

/** "17:00 bis 17:30 Uhr" */
export const timeText = (t: Pick<Upcoming['trip'], 'arriveAt' | 'until'>): string => (t.until ? `${t.arriveAt} bis ${t.until} Uhr` : `${t.arriveAt} Uhr`);

/** Card on "Heute" for a routine without a drive. */
export function RoutineCard({ up, now, quiet }: { up: Upcoming; now: Date; quiet: boolean }) {
  const wait = Math.ceil((up.arrival.getTime() - now.getTime()) / 60000);
  return (
    <a class={`hero${quiet ? ' hero--quiet' : ''}`} href="#/alltag/wann-los">
      <span class="hero__when">In {formatDuration(wait)}</span>
      <h2>{up.trip.title}</h2>
      <span class="hero__sub">{timeText(up.trip)}</span>
    </a>
  );
}

/** Card on "Heute": when to leave. `quiet` for every card after the first. */
export function LeaveCard({ up, route, now, timeZone, quiet }: { up: Upcoming; route: RouteResult; now: Date; timeZone: string; quiet: boolean }) {
  const { trip, arrival } = up;
  const there = `${trip.title}, da sein um ${formatTime(arrival, timeZone)}`;
  let when = trip.title;
  let title = `Um ${formatTime(arrival, timeZone)} da sein`;
  let lines: ComponentChildren = <span class="hero__sub">{routeProblem(route)}</span>;
  if (route.status === 'ok') {
    const leave = leaveTime(up, route);
    const wait = Math.ceil((leave.getTime() - now.getTime()) / 60000);
    const eta = new Date(now.getTime() + route.durationSec * 1000);
    const tooLate = Math.ceil((eta.getTime() - arrival.getTime()) / 60000);
    when = wait > 0 ? `In ${formatDuration(wait)}` : there;
    title = wait > 0 ? `Los um ${formatTime(leave, timeZone)}` : 'Jetzt los';
    lines = (
      <>
        <span class="hero__sub">
          {wait > 0 ? there : `Ankunft etwa ${formatTime(eta, timeZone)}${tooLate > 0 ? `, ${formatDuration(tooLate)} zu spät` : ''}`}
        </span>
        <span class="hero__sub">{driveText(route)}</span>
      </>
    );
  }
  return (
    <section class={`hero${quiet ? ' hero--quiet' : ''}`}>
      <span class="hero__when">{when}</span>
      <h2>{title}</h2>
      {lines}
      <div class="hero__foot">
        <ExternalLink class="hero__button" href={mapsUrl(trip)}>
          Navigation starten
        </ExternalLink>
        {route.status === 'ok' && <GoogleMapsMark />}
      </div>
    </section>
  );
}
