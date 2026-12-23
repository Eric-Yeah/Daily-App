import { describe, expect, it } from 'vitest';
import { openCalendar } from './caldav';
import { calendarHandler, readDecision } from './calendarHandler';
import { buildEvent, parseEvent, patchEvent, type Snap } from './calendarIcs';
import { syncCalendar, type CalendarDb, type Decision, type Link, type Routine } from './calendarSync';

const TODAY = '2026-12-23'; // a Wednesday
const NOW = Date.parse('2026-12-23T10:00:00Z');
const PATH = '/100/calendars/abc/';

const event = (lines: string[], extra: string[] = []) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:x1', ...lines, 'BEGIN:VALARM', 'SUMMARY:Alarm', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', ...extra, 'END:VCALENDAR', ''].join('\r\n');
const weekly = event(['SUMMARY:Training', 'LOCATION:Sportplatz\\nMusterweg 2', 'DTSTART;TZID=Europe/Berlin:20261201T183000', 'DTEND;TZID=Europe/Berlin:20261201T200000', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH', 'EXDATE;TZID=Europe/Berlin:20261229T183000']);

/** iCloud as far as the function talks to it. */
function fakeCloud() {
  const events = new Map<string, { ics: string; etag: string }>();
  let n = 0;
  const calls: { method: string; url: string; auth: string | null }[] = [];
  const put = (name: string, ics: string) => events.set(PATH + name, { ics, etag: `"${++n}"` });
  /** Entries a query answers without content; "ghost" ones do not exist at all. */
  const hidden = new Set<string>();
  const ghosts = new Set<string>();
  const multi = (body: string) => new Response(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${body}</d:multistatus>`, { status: 207 });
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fetch = async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    const { pathname } = new URL(url);
    calls.push({ method: init.method!, url, auth: headers.get('authorization') });
    const body = String(init.body ?? '');
    if (init.method === 'PROPFIND' && pathname === '/') return multi('<response><href>/</href><propstat><prop><current-user-principal xmlns="DAV:"><href>/100/principal/</href></current-user-principal></prop></propstat></response>');
    if (init.method === 'PROPFIND' && pathname === '/100/principal/') return multi('<d:response><d:href>/100/principal/</d:href><c:calendar-home-set xmlns:c="urn:ietf:params:xml:ns:caldav"><d:href>https://p42-caldav.icloud.com:443/100/calendars/</d:href></c:calendar-home-set></d:response>');
    if (init.method === 'PROPFIND')
      return multi(
        ['Privat/p/', 'Events/abc/']
          .map((c) => c.split('/'))
          .map(([name, id]) => `<d:response><d:href>/100/calendars/${id}/</d:href><d:propstat><d:prop><d:displayname>${name}</d:displayname><d:resourcetype><d:collection/><calendar xmlns="urn:ietf:params:xml:ns:caldav"/></d:resourcetype></d:prop></d:propstat></d:response>`)
          .join(''),
      );
    const entry = (href: string, e: { ics: string; etag: string }, content: boolean) =>
      `<d:response><d:href>${href}</d:href><d:propstat><d:prop><d:getetag>${e.etag}</d:getetag>${content ? `<c:calendar-data xmlns:c="urn:ietf:params:xml:ns:caldav">${escape(e.ics)}</c:calendar-data>` : ''}</d:prop></d:propstat></d:response>`;
    if (init.method === 'REPORT' && body.includes('calendar-multiget')) return multi([...events].filter(([href]) => body.includes(href) && !href.includes('get-only')).map(([href, e]) => entry(href, e, true)).join(''));
    if (init.method === 'REPORT') {
      expect(body).not.toContain('time-range');
      return multi(
        `<d:response><d:href>${PATH}</d:href><d:propstat><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat></d:response>` +
          [...events].map(([href, e]) => entry(href, e, !hidden.has(href))).join('') +
          [...ghosts].map((href) => entry(href, { ics: '', etag: '"0"' }, false)).join(''),
      );
    }
    if (init.method === 'GET') {
      const found = events.get(pathname);
      return found ? new Response(found.ics, { status: 200, headers: { etag: found.etag } }) : new Response(null, { status: 404 });
    }
    const old = events.get(pathname);
    if (headers.get('if-none-match') && old) return new Response(null, { status: 412 });
    if (headers.get('if-match') && headers.get('if-match') !== old?.etag) return new Response(null, { status: 412 });
    if (init.method === 'DELETE') {
      events.delete(pathname);
      return new Response(null, { status: 204 });
    }
    events.set(pathname, { ics: body, etag: `"${++n}"` });
    return new Response(null, { status: 201, headers: { etag: `"${n}"` } });
  };
  return { events, calls, put, fetch, hidden, ghosts };
}

function fakeDb(start: Routine[] = []) {
  const routines = new Map(start.map((r) => [r.id, r]));
  const links = new Map<string, Link>();
  const db: CalendarDb = {
    routines: async () => structuredClone([...routines.values()]),
    saveRoutine: async (r) => void routines.set(r.id, structuredClone(r)),
    deleteRoutine: async (id) => void routines.delete(id),
    links: async () => structuredClone([...links.values()]),
    saveLink: async (l) => void links.set(`${l.href}#${l.instance}`, structuredClone(l)),
    deleteLink: async (href, instance) => void links.delete(`${href}#${instance}`),
  };
  return { db, routines, links };
}

const routine = (over: Partial<Routine> = {}): Routine => ({
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Klavier',
  origin: '',
  destination: '',
  arrive_at: '17:00:00',
  end_at: null,
  weekdays: [1, 3],
  trip_date: null,
  buffer_min: 0,
  school_only: true,
  starts_on: null,
  ends_on: null,
  skip_dates: [],
  ...over,
});

async function setup(start: Routine[] = []) {
  const cloud = fakeCloud();
  const store = fakeDb(start);
  const run = async (decision?: Decision) => syncCalendar(store.db, await openCalendar('a@example.com', 'secret', cloud.fetch), TODAY, NOW, decision);
  /** Says yes to everything that is waiting. */
  const acceptAll = async () => {
    for (const s of (await run()).pending) await run({ href: s.href, accept: true });
  };
  return { cloud, ...store, run, acceptAll };
}

describe('calendar events', () => {
  it('reads a weekly series with place and left out day, not the alarm', () => {
    expect(parseEvent(weekly, TODAY)).toMatchObject({ ok: true, snap: { title: 'Training', place: 'Sportplatz, Musterweg 2', from: '18:30', to: '20:00', weekdays: [2, 4], date: null, skip: ['2026-12-29'] } });
  });
  it('turns other time zones into the one here', () => {
    expect(parseEvent(event(['SUMMARY:Anruf', 'DTSTART:20261224T090000Z', 'DURATION:PT30M']), TODAY)).toMatchObject({ ok: true, snap: { date: '2026-12-24', from: '10:00', to: '10:30' } });
    // Wednesday 23:30 in London is Thursday here
    expect(parseEvent(event(['SUMMARY:Spät', 'DTSTART;TZID=Europe/London:20261223T233000', 'RRULE:FREQ=WEEKLY;BYDAY=WE']), TODAY)).toMatchObject({ ok: true, snap: { from: '00:30', weekdays: [4] } });
  });
  it('knows the last day of a series', () => {
    const counted = parseEvent(event(['SUMMARY:Kurs', 'DTSTART;TZID=Europe/Berlin:20261223T170000', 'RRULE:FREQ=WEEKLY;COUNT=3']), TODAY);
    expect(counted).toMatchObject({ ok: true, snap: { weekdays: [3], endsOn: '2027-01-06' } });
  });
  it('says what it cannot show', () => {
    const why = (lines: string[]) => {
      const p = parseEvent(event(['SUMMARY:A', ...lines]), TODAY);
      return p.ok ? null : p.reason;
    };
    expect(why(['DTSTART;VALUE=DATE:20261224'])).toBe('ganztägig');
    expect(why(['DTSTART:20261224T090000', 'RRULE:FREQ=WEEKLY;INTERVAL=2'])).toBe('nicht jede Woche gleich');
    expect(why(['DTSTART:20261224T090000', 'RRULE:FREQ=MONTHLY;BYDAY=1MO'])).toBe('monatlich');
    expect(why(['DTSTART:20261224T090000', 'DTEND:20261226T090000'])).toBe('geht über mehrere Tage');
  });
  it('writes what it can read back', () => {
    const snap: Snap = { title: 'Üben; mit, Komma und ein ziemlich langer Name für Zeilen', place: 'Musterweg 2', from: '17:00', to: null, weekdays: [1, 3], date: null, startsOn: null, endsOn: '2027-03-01', skip: ['2026-12-28'] };
    expect(parseEvent(buildEvent('u1', snap, TODAY, NOW), TODAY)).toMatchObject({ ok: true, snap: { ...snap, title: snap.title.slice(0, 60) } });
  });
  it('changes only what changed and keeps the alarm', () => {
    const before = (parseEvent(weekly, TODAY) as { snap: Snap }).snap;
    const renamed = patchEvent(weekly, before, { ...before, title: 'Fußball' }, TODAY, NOW);
    expect(renamed).toContain('BEGIN:VALARM');
    expect(renamed).toContain('LOCATION:Sportplatz\\nMusterweg 2');
    expect(renamed).toContain('DTSTART;TZID=Europe/Berlin:20261201T183000');
    const later = patchEvent(weekly, before, { ...before, from: '19:00', to: '20:30' }, TODAY, NOW);
    expect(parseEvent(later, TODAY)).toMatchObject({ ok: true, snap: { from: '19:00', to: '20:30', skip: ['2026-12-29'] } });
  });
});

describe('keeping app and calendar in step', () => {
  const school = () => routine({ id: '22222222-2222-4222-8222-222222222222', origin: 'Beispielstraße 1', destination: 'Schulweg 3', title: 'Schule', weekdays: [1], buffer_min: 5 });

  it('only proposes a new event, and takes it over after a yes', async () => {
    const t = await setup([school()]);
    t.cloud.put('a.ics', weekly);
    const first = await t.run();
    expect(first).toMatchObject({ imported: 0, sent: 1, usualStart: 'Beispielstraße 1' });
    expect(first.pending).toMatchObject([{ href: `${PATH}a.ics`, title: 'Training', place: 'Sportplatz, Musterweg 2', weekdays: [2, 4] }]);
    expect(t.routines.size).toBe(1);

    expect(await t.run({ href: `${PATH}a.ics`, accept: true })).toMatchObject({ imported: 1, pending: [], sent: 0 });
    const imported = [...t.routines.values()].find((r) => r.title === 'Training')!;
    expect(imported).toMatchObject({ origin: 'Beispielstraße 1', destination: 'Sportplatz, Musterweg 2', buffer_min: 10, school_only: false, skip_dates: ['2026-12-29'] });
    expect(t.cloud.events.get(`${PATH}a.ics`)!.ics).toBe(weekly);
    expect(await t.run()).toMatchObject({ imported: 0, updated: 0, removed: 0, sent: 0, pending: [] });
    expect(t.routines.size).toBe(2);
  });

  it('writes a corrected place to the calendar, and keeps the place without a drive', async () => {
    const t = await setup();
    t.cloud.put('a.ics', weekly);
    await t.run({ href: `${PATH}a.ics`, accept: true, place: 'Hallenweg 5', origin: 'Beispielstraße 1' });
    expect([...t.routines.values()][0]).toMatchObject({ destination: 'Hallenweg 5', origin: 'Beispielstraße 1' });
    expect(t.cloud.events.get(`${PATH}a.ics`)!.ics).toContain('LOCATION:Hallenweg 5');

    const u = await setup();
    u.cloud.put('a.ics', weekly);
    await u.run({ href: `${PATH}a.ics`, accept: true }); // no start known, so no drive
    await u.run();
    expect([...u.routines.values()][0]).toMatchObject({ origin: '', destination: '' });
    expect(u.cloud.events.get(`${PATH}a.ics`)!.ics).toBe(weekly);
  });

  it('forgets a rejected event and never touches it', async () => {
    const t = await setup();
    t.cloud.put('a.ics', weekly);
    expect(await t.run({ href: `${PATH}a.ics`, accept: false })).toMatchObject({ pending: [], imported: 0 });
    t.cloud.put('a.ics', weekly.replace('SUMMARY:Training', 'SUMMARY:Anders'));
    expect(await t.run()).toMatchObject({ pending: [], sent: 0, updated: 0 });
    expect(t.cloud.events.size).toBe(1);
    expect(t.routines.size).toBe(0);
  });

  it('asks again for entries that come without content, and drops ones that do not exist', async () => {
    const t = await setup();
    for (const n of ['a.ics', 'get-only.ics']) {
      t.cloud.put(n, weekly);
      t.cloud.hidden.add(PATH + n);
    }
    t.cloud.ghosts.add(`${PATH}ghost.ics`);
    expect((await t.run()).pending.map((s) => s.href).sort()).toEqual([`${PATH}a.ics`, `${PATH}get-only.ics`]);
  });

  it('says nothing about old events', async () => {
    const t = await setup();
    t.cloud.put('old.ics', event(['SUMMARY:Gestern', 'DTSTART:20261201T090000']));
    t.cloud.put('day.ics', event(['SUMMARY:Feiertag', 'DTSTART;VALUE=DATE:20261201']));
    expect(await t.run()).toMatchObject({ pending: [], skipped: [] });
  });

  it('carries changes both ways and keeps what the calendar cannot say', async () => {
    const t = await setup([routine()]);
    await t.run();
    const [href] = [...t.cloud.events.keys()];
    t.routines.get(routine().id)!.arrive_at = '17:30';
    expect(await t.run()).toMatchObject({ sent: 1 });
    expect(t.cloud.events.get(href)!.ics).toContain('T173000');
    t.cloud.put('daily-11111111-1111-4111-8111-111111111111.ics', t.cloud.events.get(href)!.ics.replace('SUMMARY:Klavier', 'SUMMARY:Flügel'));
    expect(await t.run()).toMatchObject({ updated: 1, sent: 0 });
    expect(t.routines.get(routine().id)).toMatchObject({ title: 'Flügel', school_only: true, arrive_at: '17:30' });
  });

  it('deletes on the other side as well', async () => {
    const t = await setup([routine()]);
    await t.run();
    t.routines.clear();
    expect(await t.run()).toMatchObject({ sent: 1, imported: 0 });
    expect(t.cloud.events.size).toBe(0);
    expect(t.links.size).toBe(0);

    t.cloud.put('b.ics', weekly);
    await t.acceptAll();
    t.cloud.put('keep.ics', event(['SUMMARY:Bleibt', 'DTSTART:20261228T090000']));
    t.cloud.events.delete(`${PATH}b.ics`);
    expect(await t.run()).toMatchObject({ removed: 1 });
    expect(t.routines.size).toBe(0);
  });

  it('does not empty the app when the calendar suddenly has nothing', async () => {
    const t = await setup();
    for (const n of ['a', 'b', 'c']) t.cloud.put(`${n}.ics`, weekly);
    await t.acceptAll();
    t.cloud.events.clear();
    expect(await t.run()).toMatchObject({ removed: 0, emptyCalendar: true });
    expect(t.routines.size).toBe(3);
  });

  it('shows a moved single day and takes it away again', async () => {
    const t = await setup();
    const moved = ['BEGIN:VEVENT', 'UID:x1', 'SUMMARY:Training', 'RECURRENCE-ID;TZID=Europe/Berlin:20261231T183000', 'DTSTART;TZID=Europe/Berlin:20261230T170000', 'DTEND;TZID=Europe/Berlin:20261230T180000', 'END:VEVENT'];
    t.cloud.put('a.ics', weekly.replace('END:VCALENDAR', [...moved, 'END:VCALENDAR'].join('\r\n')));
    await t.acceptAll();
    expect([...t.routines.values()].map((r) => [r.trip_date, r.arrive_at, r.skip_dates])).toEqual([
      [null, '18:30', ['2026-12-29', '2026-12-31']],
      ['2026-12-30', '17:00', []],
    ]);
    expect(await t.run()).toMatchObject({ sent: 0, updated: 0 });
    t.cloud.put('a.ics', weekly);
    await t.run();
    expect(t.routines.size).toBe(1);
    expect(t.cloud.events.size).toBe(1);
  });

  it('leaves alone what it cannot show', async () => {
    const t = await setup();
    const monthly = event(['SUMMARY:Verein', 'DTSTART:20261224T090000', 'RRULE:FREQ=MONTHLY']);
    t.cloud.put('m.ics', monthly);
    expect(await t.run()).toMatchObject({ imported: 0, pending: [], skipped: [{ title: 'Verein', reason: 'monatlich' }] });
    expect(t.cloud.events.get(`${PATH}m.ics`)!.ics).toBe(monthly);
    expect(t.routines.size).toBe(0);
  });

  it('does not send what is over', async () => {
    const t = await setup([routine({ weekdays: [], trip_date: '2026-12-01' })]);
    await t.run();
    expect(t.cloud.events.size).toBe(0);
  });
});

describe('the function', () => {
  const post = () => new Request('https://x.test', { method: 'POST' });
  const deps = (over = {}) => {
    const cloud = fakeCloud();
    return { cloud, deps: { owner: async () => fakeDb().db, account: () => ({ user: 'a@example.com', password: 'secret' }), fetch: cloud.fetch, now: () => NOW, ...over } };
  };

  it('reads a yes or no from the request and nothing odd', () => {
    expect(readDecision({ decide: { href: '/a.ics', accept: true, place: '  Weg   1 ', junk: 1 } })).toEqual({ href: '/a.ics', accept: true, place: 'Weg 1', origin: undefined, schoolOnly: false });
    for (const bad of [null, {}, { decide: { href: 1, accept: true } }, { decide: { href: '/a', accept: 'yes' } }]) expect(readDecision(bad)).toBeUndefined();
  });
  it('serves only the owner and says when it is not set up', async () => {
    const stranger = deps({ owner: async () => null });
    expect((await calendarHandler(stranger.deps)(post())).status).toBe(401);
    expect(stranger.cloud.calls).toEqual([]);
    expect(await (await calendarHandler(deps({ account: () => null }).deps)(post())).json()).toEqual({ status: 'not_set_up' });
  });
  it('reports a wrong password without details', async () => {
    const d = deps({ fetch: async () => new Response(null, { status: 401 }) });
    expect(await (await calendarHandler(d.deps)(post())).json()).toEqual({ status: 'auth' });
  });
  it('sends the password only to icloud.com', async () => {
    const seen: string[] = [];
    const d = deps({
      fetch: async (url: string) => {
        seen.push(new URL(url).hostname);
        return new Response(null, { status: 302, headers: { location: 'https://evil.example/' } });
      },
    });
    expect(await (await calendarHandler(d.deps)(post())).json()).toEqual({ status: 'error' });
    expect(seen).toEqual(['caldav.icloud.com']);
  });
});
