// The few CalDAV requests "daily-calendar" needs from iCloud. The Apple ID and the app-specific password only ever go
// to hosts of icloud.com over https. No imports, so it can be tested with the app's test runner.
import type { CalendarServer } from './calendarSync.ts';

export const ICLOUD = 'https://caldav.icloud.com/';
export const CALENDAR_NAME = 'Events';

export class CalendarError extends Error {
  constructor(public code: 'auth' | 'no_calendar' | 'error', message: string) {
    super(message);
  }
}

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

function allowed(url: string): string {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !/(^|\.)icloud\.com$/.test(u.hostname)) throw new CalendarError('error', 'foreign host');
  return u.href;
}

const tag = (xml: string, name: string): string | null => new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'i').exec(xml)?.[1] ?? null;
const responses = (xml: string): string[] => xml.match(/<(?:[\w-]+:)?response[\s>][\s\S]*?<\/(?:[\w-]+:)?response>/gi) ?? [];

function text(value: string): string {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(value);
  if (cdata) return cdata[1];
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export async function openCalendar(user: string, password: string, fetcher: Fetch): Promise<CalendarServer> {
  const auth = `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)))}`;

  async function call(method: string, url: string, headers: Record<string, string>, body?: string): Promise<{ res: Response; url: string }> {
    let target = allowed(url);
    for (let hop = 0; hop < 4; hop++) {
      const res = await fetcher(target, { method, headers: { Authorization: auth, ...headers }, body, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
      if (res.status === 401) throw new CalendarError('auth', `${method} 401`);
      const to = res.headers.get('location');
      if (res.status < 300 || res.status >= 400 || !to) return { res, url: target };
      target = allowed(new URL(to, target).href);
    }
    throw new CalendarError('error', 'too many redirects');
  }

  async function dav(method: 'PROPFIND' | 'REPORT', url: string, depth: '0' | '1', body: string) {
    const { res, url: final } = await call(method, url, { Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' }, body);
    if (res.status !== 207) throw new CalendarError('error', `${method} ${res.status}`);
    return { xml: await res.text(), url: final };
  }

  const propfind = (props: string) => `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${props}</d:prop></d:propfind>`;
  const linkIn = (r: { xml: string; url: string }, name: string) => {
    const href = tag(tag(r.xml, name) ?? '', 'href');
    if (!href) throw new CalendarError('error', `no ${name}`);
    return new URL(text(href.trim()), r.url).href;
  };

  const principal = linkIn(await dav('PROPFIND', ICLOUD, '0', propfind('<d:current-user-principal/>')), 'current-user-principal');
  const home = linkIn(await dav('PROPFIND', principal, '0', propfind('<c:calendar-home-set/>')), 'calendar-home-set');
  const list = await dav('PROPFIND', home, '1', propfind('<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/>'));
  const found = responses(list.xml).find((r) => {
    const type = tag(r, 'resourcetype') ?? '';
    return /<(?:[\w-]+:)?calendar[\s/>]/i.test(type) && text(tag(r, 'displayname') ?? '').trim().toLowerCase() === CALENDAR_NAME.toLowerCase() && !/name=["']VTODO["']/i.test(r);
  });
  if (!found) throw new CalendarError('no_calendar', 'calendar not found');
  const base = new URL(text((tag(found, 'href') ?? '').trim()), list.url);
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const at = (href: string) => new URL(href, base).href;

  type Entry = { href: string; etag: string; ics: string };
  const read = (xml: string): Entry[] =>
    responses(xml).flatMap((r) => {
      const href = tag(r, 'href');
      if (!href) return [];
      return [{ href: new URL(text(href.trim()), base).pathname, etag: text((tag(r, 'getetag') ?? '').trim()), ics: text(tag(r, 'calendar-data') ?? '').trim() }];
    });
  const key = (href: string) => decodeURIComponent(href);

  /**
   * iCloud leaves the content of some entries out of a query. They are asked for by name, and the rest one by one.
   * Only "404 Not Found" means an entry is gone: without this it would look deleted and its routine would be removed.
   */
  async function complete(entries: Entry[]): Promise<void> {
    const open = () => entries.filter((e) => !e.ics);
    const missing = open();
    if (!missing.length) return;
    console.warn('daily-calendar', `${missing.length} of ${entries.length} entries came without content`);
    for (let i = 0; i < missing.length; i += 50) {
      const part = missing.slice(i, i + 50);
      const body =
        '<?xml version="1.0"?><c:calendar-multiget xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop>' +
        part.map((e) => `<d:href>${e.href.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</d:href>`).join('') +
        '</c:calendar-multiget>';
      const found = new Map(read((await dav('REPORT', base.href, '1', body)).xml).map((e) => [key(e.href), e]));
      for (const e of part) Object.assign(e, found.get(key(e.href))?.ics ? { ics: found.get(key(e.href))!.ics, etag: found.get(key(e.href))!.etag || e.etag } : {});
    }
    const left = open();
    if (left.length > 30) throw new CalendarError('error', `${left.length} of ${entries.length} entries without content`);
    for (const e of left) {
      const { res } = await call('GET', at(e.href), {});
      if (res.status === 404) entries.splice(entries.indexOf(e), 1);
      else if (res.status !== 200) throw new CalendarError('error', `GET ${res.status}`);
      else {
        e.ics = (await res.text()).trim();
        e.etag = res.headers.get('etag') ?? e.etag;
        if (!e.ics) throw new CalendarError('error', 'empty entry');
      }
    }
  }

  return {
    path: base.pathname,
    async list() {
      // No time range: an event that is left out here would look deleted.
      const query =
        '<?xml version="1.0"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop>' +
        '<c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>';
      const { xml } = await dav('REPORT', base.href, '1', query);
      if (!/<(?:[\w-]+:)?multistatus[\s>/]/i.test(xml)) throw new CalendarError('error', 'no list');
      // the calendar itself can be among the answers
      const entries = read(xml).filter((e) => !e.href.endsWith('/'));
      await complete(entries);
      return entries.filter((e) => e.ics);
    },
    async put(href, ics, etag) {
      const match: Record<string, string> = etag === null ? { 'If-None-Match': '*' } : etag ? { 'If-Match': etag } : {};
      const { res } = await call('PUT', at(href), { 'Content-Type': 'text/calendar; charset=utf-8', ...match }, ics);
      if (res.status === 412) return null;
      if (res.status >= 300) throw new CalendarError('error', `PUT ${res.status}`);
      return res.headers.get('etag') ?? '';
    },
    async remove(href, etag) {
      const { res } = await call('DELETE', at(href), etag ? { 'If-Match': etag } : {});
      if (res.status === 412) return false;
      if (res.status >= 300 && res.status !== 404) throw new CalendarError('error', `DELETE ${res.status}`);
      return true;
    },
  };
}
