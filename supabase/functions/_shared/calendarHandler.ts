// Request handling of "daily-calendar": who may call, and what the app gets back.
import { CalendarError, openCalendar } from './caldav.ts';
import { syncCalendar, type CalendarDb, type Decision } from './calendarSync.ts';
import { CORS, json } from './http.ts';

export interface CalendarDeps {
  /** The owner's data (read and written with their own login), or null for everyone else. */
  owner(req: Request): Promise<CalendarDb | null>;
  account(): { user: string; password: string } | null;
  fetch(input: string, init: RequestInit): Promise<Response>;
  now(): number;
}

/** The yes or no in the request body, if there is one; anything odd is ignored. */
export function readDecision(body: unknown): Decision | undefined {
  const d = (body as { decide?: Record<string, unknown> } | null)?.decide;
  const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 200) : undefined);
  if (!d || typeof d.href !== 'string' || d.href.length > 500 || typeof d.accept !== 'boolean') return undefined;
  return { href: d.href, accept: d.accept, place: text(d.place), origin: text(d.origin), schoolOnly: d.schoolOnly === true };
}

export const calendarHandler =
  (deps: CalendarDeps) =>
  async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json(405, { error: 'method' });
    try {
      const db = await deps.owner(req);
      if (!db) return json(401, { error: 'unauthorized' });
      const account = deps.account();
      if (!account) return json(200, { status: 'not_set_up' });
      const server = await openCalendar(account.user, account.password, deps.fetch);
      const now = deps.now();
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date(now));
      const decision = readDecision(await req.json().catch(() => null));
      return json(200, { status: 'ok', ...(await syncCalendar(db, server, today, now, decision)) });
    } catch (e) {
      // Never the message of a request: it could name the account or an address.
      const code = e instanceof CalendarError ? e.code : 'error';
      console.error('daily-calendar', code, e instanceof CalendarError ? e.message : 'unexpected');
      return json(200, { status: code });
    }
  };
