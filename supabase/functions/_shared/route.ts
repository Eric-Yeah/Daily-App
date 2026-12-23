// Driving time with traffic from the Google Routes API for the Edge Function "daily-route": request checks, the search
// for the right departure and the request handler (database, secret and network are passed in for route.test.ts).
//
// Google ignores an arrival time for cars, so the handler works backwards: ask for a guessed departure, then once
// more for the departure that follows from the answer. That is at most two billed requests per call.
// Google's terms: results are not stored and not read aloud. Addresses are personal: they are never logged.
import { CORS, json } from './http.ts';
import { googleReason } from './tts.ts';

export const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
/** Hard cap per month, below the 5,000 free requests of "Compute Routes Pro" (needed for traffic). */
export const MONTHLY_ROUTE_CAP = 4_000;
const FIELDS = 'routes.duration,routes.staticDuration,routes.distanceMeters,geocodingResults';
const FIRST_GUESS_SEC = 30 * 60;
/** If the departure moves by no more than this, the first answer is good enough. */
const CLOSE_ENOUGH_SEC = 120;
const MAX_AHEAD_MS = 90 * 86_400_000;

export interface RouteRequest {
  origin: string;
  destination: string;
  /** When the car should be there, buffer already taken off (ms since 1970). */
  target: number;
  guessSec: number;
}

/** The request body checked; `null` if anything is off. */
export function parseRouteRequest(body: unknown, now: number): RouteRequest | null {
  const b = body as { origin?: unknown; destination?: unknown; target?: unknown; guessSec?: unknown } | null;
  const place = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const origin = place(b?.origin);
  const destination = place(b?.destination);
  if ([origin, destination].some((p) => p.length < 3 || p.length > 200)) return null;
  const target = typeof b?.target === 'string' ? Date.parse(b.target) : NaN;
  if (!Number.isFinite(target) || target > now + MAX_AHEAD_MS || target < now - 6 * 3_600_000) return null;
  const g = b?.guessSec;
  return { origin, destination, target, guessSec: typeof g === 'number' && g > 0 && g < 86_400 ? g : FIRST_GUESS_SEC };
}

/** Body for computeRoutes. Without a departure Google takes "now" (a time in the past is refused). */
export function routesBody(r: Pick<RouteRequest, 'origin' | 'destination'>, departure: number | null) {
  return {
    origin: { address: r.origin },
    destination: { address: r.destination },
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_AWARE',
    ...(departure === null ? {} : { departureTime: new Date(departure).toISOString() }),
    languageCode: 'de',
    regionCode: 'de',
    units: 'METRIC',
  };
}

export interface Drive {
  durationSec: number; // with traffic
  staticSec: number; // without traffic
  meters: number;
  /** Google only matched an address roughly. */
  approx: boolean;
}

const seconds = (v: unknown): number => (typeof v === 'string' && /^\d+(\.\d+)?s$/.test(v) ? Math.round(parseFloat(v)) : NaN);

/** Google's answer, or null when there is no route. */
export function readRoute(data: unknown): Drive | null {
  const d = data as {
    routes?: { duration?: unknown; staticDuration?: unknown; distanceMeters?: unknown }[];
    geocodingResults?: { origin?: { partialMatch?: unknown }; destination?: { partialMatch?: unknown } };
  } | null;
  const r = d?.routes?.[0];
  const durationSec = seconds(r?.duration);
  if (!r || !Number.isFinite(durationSec)) return null;
  const staticSec = seconds(r.staticDuration);
  const g = d?.geocodingResults;
  return {
    durationSec,
    staticSec: Number.isFinite(staticSec) ? staticSec : durationSec,
    meters: typeof r.distanceMeters === 'number' ? r.distanceMeters : 0,
    approx: g?.origin?.partialMatch === true || g?.destination?.partialMatch === true,
  };
}

/** The drive that arrives at `target`: at most two queries. `null` as departure means now. */
export async function driveFor(target: number, guessSec: number, now: number, query: (departure: number | null) => Promise<Drive | null>): Promise<Drive | null> {
  const departure = (sec: number) => Math.max(now, target - sec * 1000);
  const ask = (at: number) => query(at <= now + 60_000 ? null : at);
  const first = departure(guessSec);
  const drive = await ask(first);
  if (!drive) return null;
  const second = departure(drive.durationSec);
  return Math.abs(second - first) <= CLOSE_ENOUGH_SEC * 1000 ? drive : ask(second);
}

export interface RouteDeps {
  owner(req: Request): Promise<string | null>;
  apiKey(): string | undefined;
  requestsThisMonth(): Promise<number>;
  /** Books one request; called before Google is asked, so a failed booking also stops the request. */
  addRequest(): Promise<void>;
  fetch: typeof fetch;
  now(): number;
}

class Stop extends Error {}

/** Answers { status: 'ok', …Drive } | { status: 'budget' | 'no_key' | 'no_route' } | { status: 'error', reason }. */
export function routeHandler(deps: RouteDeps): (req: Request) => Promise<Response> {
  const handle = async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return json(405, { error: 'method' });
    if (!(await deps.owner(req))) return json(401, { error: 'unauthorized' });
    const now = deps.now();
    const r = parseRouteRequest(await req.json().catch(() => null), now);
    if (!r) return json(400, { error: 'request' });
    const key = deps.apiKey();
    if (!key) return json(200, { status: 'no_key' });
    if ((await deps.requestsThisMonth()) + 2 > MONTHLY_ROUTE_CAP) return json(200, { status: 'budget' });

    try {
      const drive = await driveFor(r.target, r.guessSec, now, async (departure) => {
        await deps.addRequest();
        const res = await deps.fetch(GOOGLE_ROUTES_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
          body: JSON.stringify(routesBody(r, departure)),
        });
        if (!res.ok) throw new Stop(googleReason(res.status, await res.text()));
        return readRoute(await res.json());
      });
      return json(200, drive ? { status: 'ok', ...drive } : { status: 'no_route' });
    } catch (e) {
      // Only the short reason: Google's own message can contain the address.
      const reason = e instanceof Stop ? e.message : 'google nicht erreichbar';
      console.error('Google Routes failed:', reason);
      return json(200, { status: 'error', reason });
    }
  };
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    try {
      return await handle(req);
    } catch {
      console.error('daily-route failed');
      return json(500, { status: 'error', reason: 'server' });
    }
  };
}
