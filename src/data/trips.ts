// "Wann los": routines and places to drive to, with the time to be there (table daily.trips, protected by RLS), plus the
// driving time from Google Maps through the Edge Function "daily-route". A routine can also be without a drive (empty
// addresses). Private on purpose: addresses and travel times never reach the AI or the read-aloud text (Google also
// forbids reading them aloud); tripsPrivacy.test.ts guards this. The Study App's planning reads name and times only
// (column grant in migration 0018).
// Travel times are kept in memory only, for a few minutes. Google does not allow storing them.
import { useEffect, useState } from 'preact/hooks';
import { currentSession } from '../lib/auth';
import { holidayOn } from '../lib/holidays';
import { useResync } from '../lib/resync';
import { getSettings } from '../lib/settings';
import { daily, supabase } from '../lib/supabase';
import { fromZonedWallTime, isoDate, zonedParts } from '../lib/time';
import { failed, ok, type Block, type Holiday } from './types';

export interface Trip {
  id: string;
  title: string;
  origin: string; // "" for a routine without a drive (then destination is "" too)
  destination: string;
  arriveAt: string; // "07:45"
  until: string | null; // "09:00", optional end
  weekdays: number[]; // 1 = Monday; empty for a single day
  date: string | null; // "2026-10-12", set only for a single day
  bufferMin: number;
  schoolOnly: boolean; // weekly ones pause during the school holidays
  // Series from the calendar; the form does not change them.
  startsOn?: string | null;
  endsOn?: string | null;
  skipDates?: string[];
}
export type TripDraft = Omit<Trip, 'id'> & { id?: string };

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// ---------- When (pure) ----------

const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** "Mo bis Fr", "Mo, Mi", "täglich" */
export function weekdaysText(days: number[]): string {
  const d = [...days].sort((a, b) => a - b);
  if (d.length === 7) return 'täglich';
  if (d.length > 2 && d[d.length - 1] - d[0] === d.length - 1) return `${DAY_NAMES[d[0] - 1]} bis ${DAY_NAMES[d[d.length - 1] - 1]}`;
  return d.map((n) => DAY_NAMES[n - 1]).join(', ');
}

export const hasDrive = (t: Pick<Trip, 'destination'>): boolean => t.destination !== '';

/** Looks this far ahead for a weekly day; longer than the summer holidays. */
const LOOK_DAYS = 70;

/** The next time to be there, or null when a single trip is over. A trip counts until its arrival time. */
export function nextArrival(t: Pick<Trip, 'arriveAt' | 'weekdays' | 'date' | 'schoolOnly' | 'startsOn' | 'endsOn' | 'skipDates'>, now: Date, timeZone: string, holidays: Holiday[] = []): Date | null {
  const at = (iso: string) => fromZonedWallTime(`${iso}T${t.arriveAt}`, timeZone);
  if (t.date) {
    const d = at(t.date);
    return d && d > now ? d : null;
  }
  const today = isoDate(zonedParts(now, timeZone));
  const noon = Date.parse(`${t.startsOn && t.startsOn > today ? t.startsOn : today}T12:00:00Z`);
  for (let i = 0; i <= LOOK_DAYS; i++) {
    const day = new Date(noon + i * DAY);
    if (!t.weekdays.includes(((day.getUTCDay() + 6) % 7) + 1)) continue;
    const iso = day.toISOString().slice(0, 10);
    if (t.endsOn && iso > t.endsOn) break;
    if (t.skipDates?.includes(iso)) continue;
    if (t.schoolOnly && holidayOn(holidays, iso)) continue;
    const d = at(iso);
    if (d && d > now) return d;
  }
  return null;
}

export interface Upcoming {
  trip: Trip;
  arrival: Date;
}

/** Trips with a next time, the soonest first. */
export function upcoming(trips: Trip[], now: Date, timeZone: string, holidays: Holiday[] = []): Upcoming[] {
  return trips
    .map((trip) => ({ trip, arrival: nextArrival(trip, now, timeZone, holidays) }))
    .filter((u): u is Upcoming => u.arrival !== null)
    .sort((a, b) => a.arrival.getTime() - b.arrival.getTime());
}

export interface Drive {
  durationSec: number;
  staticSec: number;
  meters: number;
  approx: boolean;
}
export type RouteResult = ({ status: 'ok' } & Drive) | { status: 'no_key' | 'budget' | 'no_route' | 'error' };

/** Latest departure: arrival minus buffer minus drive, down to the full minute. */
export function leaveTime(u: Upcoming, d: Drive): Date {
  return new Date(Math.floor((u.arrival.getTime() - u.trip.bufferMin * MIN - d.durationSec * 1000) / MIN) * MIN);
}

/** Minutes more than without traffic; under 3 minutes counts as none. */
export function delayMin(d: Drive): number {
  const m = Math.round((d.durationSec - d.staticSec) / 60);
  return m >= 3 ? m : 0;
}

/** "Heute" shows a trip from this long before leaving until the arrival time. */
export const SHOW_BEFORE_MS = 2 * HOUR;
/** From here on the driving time is looked up, so that long drives are noticed in time as well. */
const LOOK_AHEAD_MS = 8 * HOUR;

export const worthAsking = (u: Upcoming, now: Date): boolean => u.arrival.getTime() - now.getTime() <= LOOK_AHEAD_MS;

export function showOnToday(u: Upcoming, r: RouteResult | undefined, now: Date): boolean {
  if (!hasDrive(u.trip)) return u.arrival.getTime() - now.getTime() <= SHOW_BEFORE_MS;
  if (!r || r.status === 'no_key') return false;
  if (r.status === 'ok') return leaveTime(u, r).getTime() - now.getTime() <= SHOW_BEFORE_MS;
  return u.arrival.getTime() - now.getTime() <= SHOW_BEFORE_MS + HOUR;
}

/** How long a travel time is used: 5 minutes when it is getting serious, else 30. Without an answer: try again later. */
export function maxAge(u: Upcoming, r: RouteResult, now: Date): number {
  if (r.status === 'error') return 2 * MIN;
  if (r.status !== 'ok') return 30 * MIN;
  return leaveTime(u, r).getTime() - now.getTime() <= SHOW_BEFORE_MS ? 5 * MIN : 30 * MIN;
}

/** Opens Google Maps with navigation from where you are. */
export const mapsUrl = (t: Pick<Trip, 'destination'>): string =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: t.destination, travelmode: 'driving', dir_action: 'navigate' })}`;

// ---------- Form ----------

export interface TripInput {
  title: string;
  origin: string;
  destination: string;
  drive: boolean;
  arriveAt: string;
  until: string; // "" without an end
  schoolOnly: boolean;
  kind: 'weekly' | 'once';
  weekdays: number[];
  date: string;
  buffer: string;
}
export type TripErrors = Partial<Record<'title' | 'origin' | 'destination' | 'arriveAt' | 'until' | 'weekdays' | 'date' | 'buffer' | 'form', string>>;

/** Checks the form (same limits as the database). `today` is the current day, "2026-10-12". */
export function parseTrip(input: TripInput, today: string): { draft: TripDraft; errors: null } | { draft: null; errors: TripErrors } {
  const errors: TripErrors = {};
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
  const [title, origin, destination] = [input.title, input.drive ? input.origin : '', input.drive ? input.destination : ''].map(clean);
  const place = (s: string) => s.length >= 3 && s.length <= 200;
  if (!title || title.length > 60) errors.title = 'Bitte einen Namen eintragen, z. B. Schule.';
  if (input.drive && !place(origin)) errors.origin = 'Bitte eine Adresse eintragen.';
  if (input.drive && !place(destination)) errors.destination = 'Bitte eine Adresse eintragen.';
  if (!/^\d{2}:\d{2}$/.test(input.arriveAt)) errors.arriveAt = 'Bitte eine Uhrzeit wählen.';
  if (input.until && !(input.until > input.arriveAt)) errors.until = 'Das Ende muss nach dem Beginn liegen.';
  if (input.kind === 'weekly' && !input.weekdays.length) errors.weekdays = 'Bitte mindestens einen Tag wählen.';
  if (input.kind === 'once' && !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) errors.date = 'Bitte ein Datum wählen.';
  else if (input.kind === 'once' && input.date < today) errors.date = 'Liegt in der Vergangenheit.';
  const bufferMin = !input.drive ? 0 : /^\d{1,3}$/.test(input.buffer.trim()) ? Number(input.buffer) : NaN;
  if (!(bufferMin <= 120)) errors.buffer = 'Bitte 0 bis 120 Minuten eintragen.';
  if (Object.keys(errors).length) return { draft: null, errors };
  const weekly = input.kind === 'weekly';
  return {
    draft: {
      title,
      origin,
      destination,
      arriveAt: input.arriveAt,
      until: input.until || null,
      weekdays: weekly ? [...input.weekdays].sort() : [],
      date: weekly ? null : input.date,
      bufferMin,
      schoolOnly: weekly && input.schoolOnly,
    },
    errors: null,
  };
}

// ---------- Stores ----------

export interface TripStore {
  load(): Promise<Block<Trip[]>>;
  /** These return an error text, or null when it worked. */
  save(draft: TripDraft): Promise<string | null>;
  remove(id: string): Promise<string | null>;
  /** Driving time that arrives at `target`; `guessSec` is the last known one and saves a request. */
  route(t: Trip, target: Date, guessSec?: number): Promise<RouteResult>;
  subscribe(listener: () => void): () => void;
  /** Read again, because something else wrote to the table. */
  reload?(): void;
}

interface Row {
  id: string;
  title: string;
  origin: string;
  destination: string;
  arrive_at: string;
  weekdays: number[];
  trip_date: string | null;
  buffer_min: number;
  end_at: string | null;
  school_only: boolean;
  starts_on: string | null;
  ends_on: string | null;
  skip_dates: string[] | null;
}

const COLUMNS = 'id,title,origin,destination,arrive_at,weekdays,trip_date,buffer_min,end_at,school_only,starts_on,ends_on,skip_dates';
const SAVE_ERROR = 'Speichern gerade nicht möglich. Versuch es gleich nochmal.';

/** Whatever the function answered, as a result; anything unexpected is an error. */
export function readRouteAnswer(data: unknown): RouteResult {
  const d = data as Partial<Drive> & { status?: unknown } | null;
  if (d?.status === 'no_key' || d?.status === 'budget' || d?.status === 'no_route') return { status: d.status };
  if (d?.status !== 'ok' || typeof d.durationSec !== 'number') return { status: 'error' };
  return { status: 'ok', durationSec: d.durationSec, staticSec: d.staticSec ?? d.durationSec, meters: d.meters ?? 0, approx: d.approx === true };
}

const localChanges = new Set<() => void>();
/** Told after a routine was saved or deleted in this app. */
export function onLocalTripChange(listener: () => void): () => void {
  localChanges.add(listener);
  return () => void localChanges.delete(listener);
}

function createSupabaseTrips(): TripStore {
  const listeners = new Set<() => void>();
  const finish = (error: unknown) => {
    if (error) return SAVE_ERROR;
    listeners.forEach((l) => l());
    localChanges.forEach((l) => l());
    return null;
  };
  const table = () => daily().from('trips');
  return {
    async load() {
      const { data, error } = await table().select(COLUMNS).order('created_at');
      if (error) return failed('Deine Routinen sind gerade nicht verfügbar.');
      return ok((data as Row[]).map((r) => ({ id: r.id, title: r.title, origin: r.origin, destination: r.destination, arriveAt: r.arrive_at.slice(0, 5), weekdays: r.weekdays, date: r.trip_date, bufferMin: r.buffer_min, until: r.end_at?.slice(0, 5) ?? null, schoolOnly: r.school_only, startsOn: r.starts_on, endsOn: r.ends_on, skipDates: r.skip_dates ?? [] })));
    },
    async save({ id, title, origin, destination, arriveAt, until, weekdays, date, bufferMin, schoolOnly }) {
      const row = { title, origin, destination, arrive_at: arriveAt, end_at: until, weekdays, trip_date: date, buffer_min: bufferMin, school_only: schoolOnly };
      const { error } = id ? await table().update(row).eq('id', id) : await table().insert(row);
      return finish(error);
    },
    async remove(id) {
      const { error } = await table().delete().eq('id', id);
      return finish(error);
    },
    async route(t, target, guessSec) {
      try {
        const { data, error } = await supabase().functions.invoke('daily-route', { body: { origin: t.origin, destination: t.destination, target: target.toISOString(), guessSec } });
        return error ? { status: 'error' } : readRouteAnswer(data);
      } catch {
        return { status: 'error' };
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reload: () => listeners.forEach((l) => l()),
  };
}

/** Without login (local demo): kept in memory only, with an invented driving time. */
export function createMemoryTrips(initial: Trip[] = []): TripStore {
  let trips = initial;
  let next = 1;
  const listeners = new Set<() => void>();
  const set = (t: Trip[]) => {
    trips = t;
    listeners.forEach((f) => f());
    return null;
  };
  return {
    load: async () => ok(trips),
    save: async ({ id, ...draft }) => set(id ? trips.map((t) => (t.id === id ? { ...draft, id } : t)) : [...trips, { ...draft, id: `neu-${next++}` }]),
    remove: async (id) => set(trips.filter((t) => t.id !== id)),
    route: async () => ({ status: 'ok', durationSec: 24 * 60, staticSec: 18 * 60, meters: 18300, approx: false }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Invented examples for "Beispieldaten anzeigen" without login. */
const mockTrips = (): Trip[] => [
  { id: 't1', title: 'Schule', origin: 'Beispielstraße 1, Musterstadt', destination: 'Musterweg 2, Musterstadt', arriveAt: '07:45', until: '13:00', weekdays: [1, 2, 3, 4, 5], date: null, bufferMin: 10, schoolOnly: true },
  { id: 't2', title: 'Fußball', origin: 'Beispielstraße 1, Musterstadt', destination: 'Sportplatz, Musterdorf', arriveAt: '18:30', until: '20:00', weekdays: [2, 4], date: null, bufferMin: 10, schoolOnly: false },
  { id: 't3', title: 'Klavier üben', origin: '', destination: '', arriveAt: '17:00', until: '17:30', weekdays: [1, 2, 3, 4, 5, 6, 7], date: null, bufferMin: 0, schoolOnly: false },
];

let store: { key: string; value: TripStore } | null = null;

export function getTripStore(): TripStore {
  const userId = currentSession()?.user.id;
  const key = userId ?? (getSettings().showMockData ? 'mock' : 'memory');
  if (!store || store.key !== key) {
    store = { key, value: userId ? createSupabaseTrips() : createMemoryTrips(key === 'mock' ? mockTrips() : []) };
    routes.clear();
  }
  return store.value;
}

/** Loads the trips and reloads after every change; a failed refresh keeps the last good list (in memory only). */
export function useTrips(): { block: Block<Trip[]> | undefined; store: TripStore } {
  const s = getTripStore();
  const [block, setBlock] = useState<Block<Trip[]>>();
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

// ---------- Travel times (memory only) ----------

interface Entry {
  at: number;
  result?: RouteResult;
  loading: boolean;
}
const routes = new Map<string, Entry>();
const routeListeners = new Set<() => void>();
/** Changes with everything that changes the answer. */
export const routeKey = ({ trip, arrival }: Upcoming): string => [trip.id, trip.origin, trip.destination, trip.bufferMin, arrival.getTime()].join('|');

function request(s: TripStore, u: Upcoming, now: Date): void {
  const key = routeKey(u);
  const old = routes.get(key);
  if (old?.loading) return;
  if (old?.result && Date.now() - old.at < maxAge(u, old.result, now)) return;
  routes.set(key, { at: old?.at ?? 0, result: old?.result, loading: true });
  const guess = old?.result?.status === 'ok' ? old.result.durationSec : undefined;
  void s.route(u.trip, new Date(u.arrival.getTime() - u.trip.bufferMin * MIN), guess).then((result) => {
    for (const [k] of routes) if (Number(k.split('|').at(-1)) < now.getTime() - HOUR) routes.delete(k);
    routes.set(key, { at: Date.now(), result, loading: false });
    routeListeners.forEach((l) => l());
  });
}

/** Travel times for these trips, refreshed while the app is visible. */
export function useRoutes(wanted: Upcoming[], s: TripStore, now: Date): (u: Upcoming) => RouteResult | undefined {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    routeListeners.add(l);
    return () => void routeListeners.delete(l);
  }, []);
  const keys = wanted.map(routeKey).join('\n');
  useEffect(() => {
    if (document.visibilityState === 'visible') wanted.forEach((u) => request(s, u, now));
  }, [keys, s, now]);
  return (u) => routes.get(routeKey(u))?.result;
}
