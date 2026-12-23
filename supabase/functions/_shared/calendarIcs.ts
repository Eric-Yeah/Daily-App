// Calendar events (iCalendar, RFC 5545) as far as "Wann los" can show them: a single day or a weekly series with
// times. No imports, so the app's test runner can test it. All wall clock times are Europe/Berlin.

export const ZONE = 'Europe/Berlin';
const DAY = 86_400_000;
const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** What a routine and a calendar event have in common. */
export interface Snap {
  title: string;
  place: string;
  from: string; // "17:00"
  to: string | null;
  weekdays: number[]; // 1 = Monday; empty for a single day
  date: string | null;
  startsOn: string | null; // first day of a series that has not started yet
  endsOn: string | null; // last day of a series
  skip: string[]; // days the series leaves out
}

/** One occurrence of a series that was moved or changed on its own. */
export interface Moved {
  original: string; // the day it replaces
  snap: Snap;
}

export type Parsed = { ok: true; uid: string; snap: Snap; moved: Moved[] } | { ok: false; uid: string; title: string; reason: string; past: boolean };

export const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekdayOf = (iso: string): number => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

// ---------- Time zones ----------

// Building a formatter is slow, and a personal calendar can hold thousands of events.
const formats = new Map<string, Intl.DateTimeFormat>();

function wall(ms: number, timeZone: string): { date: string; time: string } {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formats.set(timeZone, format);
  }
  const p = Object.fromEntries(format.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** The moment a wall clock shows this in the given zone. */
export function zoned(date: string, time: string, timeZone: string): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const offset = (at: number) => {
    const w = wall(at, timeZone);
    return Date.parse(`${w.date}T${w.time}:00Z`) - at;
  };
  return guess - offset(guess - offset(guess));
}

// ---------- Reading ----------

export interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
  raw: string;
}
export interface Component {
  name: string;
  props: Prop[];
  children: Component[];
}

function readLine(line: string): Prop | null {
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ':' && !quoted) {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const [name, ...rest] = line.slice(0, colon).match(/(?:[^;"]|"[^"]*")+/g) ?? [''];
  const params = Object.fromEntries(rest.map((p) => [p.slice(0, p.indexOf('=')).toUpperCase(), p.slice(p.indexOf('=') + 1).replace(/^"|"$/g, '')]));
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1), raw: line };
}

/** The calendar as a tree, so that the lines of an alarm are never taken for the event's own. */
export function readIcs(text: string): Component {
  const root: Component = { name: '', props: [], children: [] };
  const open: Component[] = [root];
  for (const line of text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    const p = readLine(line);
    if (!p) continue;
    if (p.name === 'BEGIN') {
      const c: Component = { name: p.value.trim().toUpperCase(), props: [], children: [] };
      open[open.length - 1].children.push(c);
      open.push(c);
    } else if (p.name === 'END') {
      if (open.length > 1) open.pop();
    } else open[open.length - 1].props.push(p);
  }
  return root;
}

const prop = (c: Component, name: string) => c.props.find((p) => p.name === name);
const unescapeText = (v: string) => v.replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));

interface When {
  date: string;
  time: string | null; // null for a whole day
  shift: number; // days between the date as written and the date here
}

function readWhen(value: string, params: Record<string, string>): When | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4]) return { date, time: null, shift: 0 };
  const time = `${m[4]}:${m[5]}`;
  let zone = m[6] ? 'UTC' : (params.TZID ?? ZONE);
  if (zone === ZONE) return { date, time, shift: 0 };
  try {
    const here = wall(zoned(date, time, zone), ZONE);
    return { ...here, shift: Math.round((Date.parse(here.date) - Date.parse(date)) / DAY) };
  } catch {
    zone = ZONE; // unknown zone name: take the time as written
    return { date, time, shift: 0 };
  }
}

const readProp = (c: Component, name: string) => {
  const p = prop(c, name);
  return p ? readWhen(p.value, p.params) : null;
};

function minutesLong(c: Component, start: When): number | null {
  const end = readProp(c, 'DTEND');
  if (end?.time) return (zoned(end.date, end.time, ZONE) - zoned(start.date, start.time!, ZONE)) / 60_000;
  const d = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(prop(c, 'DURATION')?.value ?? '');
  return d ? Number(d[1] ?? 0) * 1440 + Number(d[2] ?? 0) * 60 + Number(d[3] ?? 0) : null;
}

/** The parts every occurrence has: name, place, time. Or why it cannot be shown. */
function readBase(c: Component): { title: string; place: string; start: When; from: string; to: string | null } | { title: string; reason: string } {
  const title = Array.from(unescapeText(prop(c, 'SUMMARY')?.value ?? '').replace(/\s+/g, ' ').trim()).slice(0, 60).join('') || 'Termin';
  const place = unescapeText(prop(c, 'LOCATION')?.value ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ')
    .replace(/\s+/g, ' ')
    .slice(0, 200);
  const start = readProp(c, 'DTSTART');
  if (!start) return { title, reason: 'ohne Beginn' };
  if (!start.time) return { title, reason: 'ganztägig' };
  const long = minutesLong(c, start);
  if (long !== null && long >= 1440) return { title, reason: 'geht über mehrere Tage' };
  const end = long !== null && long > 0 ? wall(zoned(start.date, start.time, ZONE) + long * 60_000, ZONE) : null;
  const noEnd = prop(c, 'X-DAILY-NOEND') && long === 60;
  const to = end && !noEnd && end.date === start.date && end.time > start.time ? end.time : null;
  return { title, place, start, from: start.time, to };
}

/** Days of the week and the last day of a repeating event, or why the rule is too much. */
function readRule(rule: string, start: When): { weekdays: number[]; endsOn: string | null } | { reason: string } {
  const r = Object.fromEntries(rule.split(';').map((s) => s.split('=') as [string, string]));
  const extra = Object.keys(r).find((k) => !['FREQ', 'INTERVAL', 'BYDAY', 'UNTIL', 'COUNT', 'WKST'].includes(k));
  if (r.FREQ !== 'WEEKLY' && r.FREQ !== 'DAILY') return { reason: r.FREQ === 'MONTHLY' ? 'monatlich' : r.FREQ === 'YEARLY' ? 'jährlich' : 'seltene Wiederholung' };
  if ((r.INTERVAL ?? '1') !== '1' || extra) return { reason: 'nicht jede Woche gleich' };
  let days: number[];
  if (r.BYDAY) {
    days = r.BYDAY.split(',').map((d) => WEEKDAYS.indexOf(d) + 1);
    if (days.includes(0)) return { reason: 'nicht jede Woche gleich' };
  } else days = r.FREQ === 'DAILY' ? [1, 2, 3, 4, 5, 6, 7] : [weekdayOf(addDays(start.date, -start.shift))];
  const weekdays = [...new Set(days.map((d) => ((d - 1 + start.shift + 7) % 7) + 1))].sort();
  let endsOn: string | null = null;
  if (r.UNTIL) {
    const u = readWhen(r.UNTIL, {});
    if (u) endsOn = u.time && u.time < start.time! ? addDays(u.date, -1) : u.date;
  } else if (r.COUNT) {
    let left = Math.min(Number(r.COUNT) || 1, 2000);
    let day = start.date;
    for (let i = 0; i < 15_000 && left > 0; i++, day = addDays(day, 1)) {
      if (weekdays.includes(weekdayOf(day))) {
        left--;
        endsOn = day;
      }
    }
  }
  return { weekdays, endsOn };
}

export function parseEvent(ics: string, today: string): Parsed {
  const events = readIcs(ics).children.flatMap((c) => c.children).filter((c) => c.name === 'VEVENT');
  const master = events.find((e) => !prop(e, 'RECURRENCE-ID')) ?? events[0];
  if (!master) return { ok: false, uid: '', title: 'Termin', reason: 'kein Termin', past: true };
  const uid = prop(master, 'UID')?.value ?? '';
  const base = readBase(master);
  // an old single event needs no notice
  const past = !prop(master, 'RRULE') && (readProp(master, 'DTEND')?.date ?? readProp(master, 'DTSTART')?.date ?? today) < today;
  const no = (reason: string): Parsed => ({ ok: false, uid, title: base.title, reason, past });
  if ('reason' in base) return no(base.reason);
  if (master.props.some((p) => p.name === 'RDATE')) return no('einzelne Zusatztage');
  const { title, place, start, from, to } = base;
  const single: Snap = { title, place, from, to, weekdays: [], date: start.date, startsOn: null, endsOn: null, skip: [] };

  const rule = prop(master, 'RRULE')?.value;
  if (!rule || prop(master, 'RECURRENCE-ID')) return { ok: true, uid, snap: single, moved: [] };
  const read = readRule(rule, start);
  if ('reason' in read) return no(read.reason);

  const skip = new Set<string>();
  for (const p of master.props.filter((x) => x.name === 'EXDATE')) {
    for (const v of p.value.split(',')) {
      const w = readWhen(v, p.params);
      if (w) skip.add(w.date);
    }
  }
  const moved: Moved[] = [];
  for (const e of events.filter((x) => x !== master)) {
    const original = readProp(e, 'RECURRENCE-ID')?.date;
    if (!original) continue;
    skip.add(original);
    if (prop(e, 'STATUS')?.value === 'CANCELLED') continue;
    const b = readBase(e);
    if (!('reason' in b) && b.start.date >= today) moved.push({ original, snap: { title: b.title, place: b.place, from: b.from, to: b.to, weekdays: [], date: b.start.date, startsOn: null, endsOn: null, skip: [] } });
  }
  return {
    ok: true,
    uid,
    snap: {
      ...single,
      weekdays: read.weekdays,
      date: null,
      startsOn: start.date > today ? start.date : null,
      endsOn: read.endsOn,
      skip: [...skip].filter((d) => d >= today).sort(),
    },
    moved,
  };
}

/** Nothing left to show: a single day or a whole series that is over. */
export const isOver = (s: Pick<Snap, 'date' | 'endsOn'>, today: string): boolean => (s.date ?? s.endsOn ?? today) < today;

// ---------- Writing ----------

const escapeText = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
const compact = (iso: string) => iso.replace(/-/g, '');
const local = (date: string, time: string) => `${compact(date)}T${time.replace(':', '')}00`;
const utcStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');

/** Long lines are folded at 75 bytes. */
function fold(line: string): string {
  const out: string[] = [''];
  let bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > 73) {
      out.push(' ');
      bytes = 1;
    }
    out[out.length - 1] += ch;
    bytes += n;
  }
  return out.join('\r\n');
}

const TIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Berlin',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** The lines that say when it takes place. `base` is the day a series starts on (at the earliest). */
function timeLines(s: Snap, base: string): string[] {
  let first = s.date ?? (s.startsOn && s.startsOn > base ? s.startsOn : base);
  if (!s.date) while (!s.weekdays.includes(weekdayOf(first))) first = addDays(first, 1);
  const end = s.to ?? wall(zoned(first, s.from, ZONE) + 3_600_000, ZONE).time;
  const endDay = end > s.from ? first : addDays(first, 1);
  return [
    `DTSTART;TZID=${ZONE}:${local(first, s.from)}`,
    `DTEND;TZID=${ZONE}:${local(endDay, end)}`,
    ...(s.to ? [] : ['X-DAILY-NOEND:TRUE']),
    ...(s.date ? [] : [`RRULE:FREQ=WEEKLY;BYDAY=${s.weekdays.map((d) => WEEKDAYS[d - 1]).join(',')}${s.endsOn ? `;UNTIL=${utcStamp(zoned(s.endsOn, '23:59', ZONE))}` : ''}`]),
    ...(s.date ? [] : s.skip.map((d) => `EXDATE;TZID=${ZONE}:${local(d, s.from)}`)),
  ];
}

export function buildEvent(uid: string, s: Snap, today: string, now: number): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daily//Wann los//DE',
    ...TIMEZONE,
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    `SUMMARY:${escapeText(s.title)}`,
    ...(s.place ? [`LOCATION:${escapeText(s.place)}`] : []),
    ...timeLines(s, today),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const sameSnap = (a: Snap, b: Snap): boolean =>
  (['title', 'place', 'from', 'to', 'weekdays', 'date', 'startsOn', 'endsOn', 'skip'] as const).every((k) => same(a[k], b[k]));

function writeComponent(c: Component): string[] {
  const inner = [...c.props.map((p) => p.raw), ...c.children.flatMap(writeComponent)];
  return c.name ? [`BEGIN:${c.name}`, ...inner, `END:${c.name}`] : inner;
}

/**
 * Takes what changed in the app over into an existing event. Everything else in it stays: notes, alarms, links.
 * `before` is what app and calendar agreed on last time.
 */
export function patchEvent(ics: string, before: Snap, after: Snap, today: string, now: number): string {
  const root = readIcs(ics);
  const calendar = root.children.find((c) => c.name === 'VCALENDAR');
  const master = calendar?.children.find((c) => c.name === 'VEVENT' && !prop(c, 'RECURRENCE-ID'));
  if (!calendar || !master) return buildEvent('', after, today, now);
  const replace = (names: string[], lines: string[]) => {
    master.props = [...master.props.filter((p) => !names.includes(p.name)), ...lines.map((l) => readLine(l)!)];
  };
  if (before.title !== after.title) replace(['SUMMARY'], [`SUMMARY:${escapeText(after.title)}`]);
  if (before.place !== after.place) replace(['LOCATION', 'X-APPLE-STRUCTURED-LOCATION'], after.place ? [`LOCATION:${escapeText(after.place)}`] : []);
  const moved = (['from', 'weekdays', 'date'] as const).some((k) => !same(before[k], after[k]));
  if (moved || (['to', 'startsOn', 'endsOn', 'skip'] as const).some((k) => !same(before[k], after[k]))) {
    const start = readProp(master, 'DTSTART')?.date ?? today;
    replace(['DTSTART', 'DTEND', 'DURATION', 'RRULE', 'EXDATE', 'X-DAILY-NOEND'], timeLines(after, start));
    // single changed days belong to the old time or weekdays
    if (moved) calendar.children = calendar.children.filter((c) => c === master || c.name !== 'VEVENT');
  }
  const sequence = Number(prop(master, 'SEQUENCE')?.value ?? 0) + 1;
  replace(['DTSTAMP', 'SEQUENCE'], [`DTSTAMP:${utcStamp(now)}`, `SEQUENCE:${sequence}`]);
  return writeComponent(root).map(fold).join('\r\n') + '\r\n';
}
