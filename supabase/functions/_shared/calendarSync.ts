// Keeps the routines of "Wann los" and one calendar in step (Edge Function "daily-calendar"; database and calendar are
// passed in for calendarSync.test.ts). New events of the calendar are only proposed; the owner takes them over or
// rejects them. Names, times and the destination go to the owner's own iCloud calendar and nowhere else.
import { buildEvent, isOver, parseEvent, patchEvent, sameSnap, type Snap } from './calendarIcs.ts';

export interface Routine {
  id: string;
  title: string;
  origin: string;
  destination: string;
  arrive_at: string;
  end_at: string | null;
  weekdays: number[];
  trip_date: string | null;
  buffer_min: number;
  school_only: boolean;
  starts_on: string | null;
  ends_on: string | null;
  skip_dates: string[];
}

/** Which event belongs to which routine, and what both looked like when they last agreed. */
export interface Link {
  href: string; // path of the event on the calendar server
  instance: string; // "" for the event itself, else the day a single moved occurrence replaces
  trip_id: string;
  etag: string;
  snap: Snap;
  rejected?: boolean; // the owner does not want this event; it is left alone
}

/** A new event waiting for the owner's yes or no. */
export interface Suggestion {
  href: string;
  title: string;
  place: string;
  from: string;
  to: string | null;
  weekdays: number[];
  date: string | null;
  startsOn: string | null;
  endsOn: string | null;
}

export interface Decision {
  href: string;
  accept: boolean;
  place?: string; // as confirmed, may differ from the event
  origin?: string; // start of the drive
  schoolOnly?: boolean;
}

export interface CalendarDb {
  routines(): Promise<Routine[]>;
  saveRoutine(r: Routine): Promise<void>;
  deleteRoutine(id: string): Promise<void>;
  links(): Promise<Link[]>;
  saveLink(l: Link): Promise<void>;
  deleteLink(href: string, instance: string): Promise<void>;
}

export interface CalendarServer {
  /** Path of the calendar, ending with "/". */
  path: string;
  list(): Promise<{ href: string; etag: string; ics: string }[]>;
  /** New ETag ("" if the server does not say), or null if the event was changed (or exists) meanwhile. */
  put(href: string, ics: string, etag: string | null): Promise<string | null>;
  remove(href: string, etag: string): Promise<boolean>;
}

export interface SyncReport {
  imported: number;
  updated: number;
  removed: number;
  sent: number;
  skipped: { title: string; reason: string }[];
  /** The calendar came back empty although several routines are in it: nothing was deleted. */
  emptyCalendar: boolean;
  pending: Suggestion[];
  /** Where drives usually start, to prefill a confirmation. */
  usualStart: string;
}

export const snapOf = (r: Routine): Snap => ({
  title: r.title,
  place: r.destination,
  from: r.arrive_at.slice(0, 5),
  to: r.end_at?.slice(0, 5) ?? null,
  weekdays: [...r.weekdays].sort(),
  date: r.trip_date,
  startsOn: r.starts_on,
  endsOn: r.ends_on,
  skip: [...(r.skip_dates ?? [])].sort(),
});

/** An id that follows from the event, so that a repeated run never creates a second routine. */
export async function idFor(text: string): Promise<string> {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** The routine as the event describes it. What the calendar cannot say (start, buffer, school) stays. */
function apply(id: string, snap: Snap, old: Routine | undefined, start: string): Routine {
  const origin = old ? old.origin : start; // a routine the owner keeps without a drive stays so
  const drive = snap.place.length >= 3 && origin !== '';
  return {
    id,
    title: snap.title,
    origin: drive ? origin : '',
    destination: drive ? snap.place : '',
    arrive_at: snap.from,
    end_at: snap.to,
    weekdays: snap.weekdays,
    trip_date: snap.date,
    buffer_min: old?.buffer_min ?? (drive ? 10 : 0),
    school_only: snap.date ? false : (old?.school_only ?? false),
    starts_on: snap.startsOn,
    ends_on: snap.endsOn,
    skip_dates: snap.skip,
  };
}

export async function syncCalendar(db: CalendarDb, server: CalendarServer, today: string, now: number, decision?: Decision): Promise<SyncReport> {
  const report: SyncReport = { imported: 0, updated: 0, removed: 0, sent: 0, skipped: [], emptyCalendar: false, pending: [], usualStart: '' };
  const events = new Map((await server.list()).map((e) => [e.href, e]));
  const routines = new Map((await db.routines()).map((r) => [r.id, r]));
  let links = await db.links();

  // Another or a new calendar: forget what belonged to the old one, the routines stay and are sent again.
  for (const l of links.filter((x) => !x.href.startsWith(server.path))) {
    if (l.instance) {
      await db.deleteRoutine(l.trip_id);
      routines.delete(l.trip_id);
    }
    await db.deleteLink(l.href, l.instance);
  }
  links = links.filter((x) => x.href.startsWith(server.path));

  const linked = new Set(links.map((l) => l.trip_id));
  const start = [...routines.values()].reverse().find((r) => r.origin)?.origin ?? '';
  report.usualStart = start;
  const guard = events.size === 0 && links.filter((l) => !l.instance && !l.rejected).length >= 3;

  const forget = async (l: Link) => {
    await db.deleteLink(l.href, l.instance);
    links = links.filter((x) => x !== l);
  };
  const drop = async (l: Link) => {
    if (routines.delete(l.trip_id)) {
      await db.deleteRoutine(l.trip_id);
      report.removed++;
    }
    await forget(l);
  };
  const keep = async (l: Link) => {
    await db.saveLink(l);
    linked.add(l.trip_id);
  };
  const store = async (r: Routine) => {
    await db.saveRoutine(r);
    routines.set(r.id, r);
  };

  /** Single moved days of a series only go from the calendar to the app. */
  const takeMoved = async (href: string, etag: string, moved: { original: string; snap: Snap }[]) => {
    for (const l of links.filter((x) => x.href === href && x.instance && !moved.some((m) => m.original === x.instance))) await drop(l);
    for (const m of moved) {
      const id = await idFor(`${href}#${m.original}`);
      const r = apply(id, m.snap, routines.get(id), start);
      await store(r);
      await keep({ href, instance: m.original, trip_id: id, etag, snap: snapOf(r) });
    }
  };

  /** A change in the calendar to a routine that is already taken over. */
  const take = async (event: { href: string; etag: string; ics: string }, id: string) => {
    const parsed = parseEvent(event.ics, today);
    if (!parsed.ok) {
      report.skipped.push({ title: parsed.title, reason: parsed.reason });
      for (const l of links.filter((x) => x.href === event.href)) await drop(l);
      events.delete(event.href);
      return;
    }
    const r = apply(id, parsed.snap, routines.get(id), start);
    await store(r);
    await keep({ href: event.href, instance: '', trip_id: id, etag: event.etag, snap: snapOf(r) });
    report.updated++;
    await takeMoved(event.href, event.etag, parsed.moved);
  };

  /** The owner's yes or no to a proposed event. */
  const decide = async (d: Decision) => {
    const event = events.get(d.href);
    if (!event || links.some((l) => l.href === d.href)) return;
    const parsed = parseEvent(event.ics, today);
    if (!parsed.ok) return;
    const id = await idFor(event.href);
    const link: Link = { href: event.href, instance: '', trip_id: id, etag: event.etag, snap: parsed.snap };
    if (!d.accept) {
      link.rejected = true;
    } else {
      const place = (d.place ?? parsed.snap.place).trim();
      const origin = (d.origin ?? start).trim();
      const drive = place.length >= 3 && origin.length >= 3;
      const r: Routine = {
        ...apply(id, parsed.snap, undefined, ''),
        origin: drive ? origin : '',
        destination: drive ? place : '',
        buffer_min: drive ? 10 : 0,
        school_only: !parsed.snap.date && d.schoolOnly === true,
      };
      await store(r);
      // A place the owner changed differs from the event here and is written to the calendar below. Without a drive
      // the event keeps its place.
      link.snap = { ...snapOf(r), place: drive && place !== parsed.snap.place ? parsed.snap.place : snapOf(r).place };
      report.imported++;
    }
    await keep(link);
    links.push(link);
    if (d.accept) await takeMoved(event.href, event.etag, parsed.moved);
  };

  /** One event the server refuses must not stop the rest; it is tried again next time. */
  const write = async (href: string, ics: string, etag: string | null, title: string) => {
    try {
      return await server.put(href, ics, etag);
    } catch {
      report.skipped.push({ title, reason: 'Senden fehlgeschlagen' });
      return undefined;
    }
  };

  const send = async (r: Routine, href: string) => {
    const snap = snapOf(r);
    const etag = await write(href, buildEvent(`daily-${r.id}@daily`, snap, today, now), null, r.title);
    if (etag === undefined) return;
    // Already there (a run broke off before it could note it): link it, the next run reads it.
    await keep({ href, instance: '', trip_id: r.id, etag: etag ?? '', snap });
    if (etag !== null) report.sent++;
  };

  if (decision) await decide(decision);

  // 1) what is linked already
  for (const l of links.filter((x) => !x.instance)) {
    const event = events.get(l.href);
    const routine = routines.get(l.trip_id);
    if (l.rejected) {
      if (!event && events.size) await forget(l);
    } else if (!event) {
      if (routine && guard) report.emptyCalendar = true;
      else if (routine && !sameSnap(snapOf(routine), l.snap)) await send(routine, l.href);
      else for (const x of links.filter((y) => y.href === l.href)) await drop(x);
    } else if (!routine) {
      // Deleted in the app. If the event was changed since then, it counts as new and comes back.
      if (event.etag === l.etag) {
        if (await server.remove(l.href, event.etag)) {
          for (const x of links.filter((y) => y.href === l.href)) await drop(x);
          events.delete(l.href);
          report.sent++;
        }
      } else await forget(l);
    } else if (event.etag !== l.etag) {
      await take(event, routine.id);
    } else if (!sameSnap(snapOf(routine), l.snap)) {
      const snap = snapOf(routine);
      const etag = await write(l.href, patchEvent(event.ics, l.snap, snap, today, now), event.etag, snap.title);
      if (typeof etag === 'string') {
        await keep({ ...l, etag, snap });
        report.sent++;
      }
    }
  }

  // 2) events the app does not know yet
  const known = new Set(links.filter((l) => !l.instance).map((l) => l.href));
  const current = new Set((await db.links()).filter((l) => !l.instance).map((l) => l.href));
  for (const event of events.values()) {
    if (known.has(event.href) || current.has(event.href)) continue;
    const own = /UID:daily-([0-9a-f-]{36})@daily/.exec(event.ics.replace(/\r?\n[ \t]/g, ''))?.[1];
    if (own && routines.has(own)) {
      await take(event, own);
      continue;
    }
    const parsed = parseEvent(event.ics, today);
    if (!parsed.ok) {
      if (!parsed.past) report.skipped.push({ title: parsed.title, reason: parsed.reason });
    } else if (!isOver(parsed.snap, today) || parsed.moved.length) {
      const { title, place, from, to, weekdays, date, startsOn, endsOn } = parsed.snap;
      report.pending.push({ href: event.href, title, place, from, to, weekdays, date, startsOn, endsOn });
    }
  }
  const day = (s: Suggestion) => `${s.date ?? s.startsOn ?? today} ${s.from}`;
  report.pending.sort((a, b) => day(a).localeCompare(day(b)));

  // 3) routines the calendar does not know yet
  for (const r of routines.values()) {
    if (!linked.has(r.id) && !isOver(snapOf(r), today)) await send(r, `${server.path}daily-${r.id}.ics`);
  }
  return report;
}
