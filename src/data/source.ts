import { currentSession } from '../lib/auth';
import { getSettings } from '../lib/settings';
import { liveAfternoon, liveEvening, liveMorning } from './live';
import { marketAfternoon, marketEvening, marketMorning } from './market';
import { createMockSource } from './mock';
import { empty, type DataSource } from './types';

// Finance data for the Depot tab. Signed in with positions, everything is real (prices, indices, US market from the
// price tables that the Edge Function "daily-prices" fills; news, events and briefings). Without positions the base
// source (mock data or empty states) is shown. "Heute" and "Alltag" use daySource.ts instead.
const NO_SOURCE = 'Noch keine Datenquelle verbunden.';

function createEmptySource(): DataSource {
  const e = <T>() => empty<T>(NO_SOURCE);
  return {
    kind: 'none',
    async morning() {
      return {
        indices: e(),
        important: e(),
        depot: empty('Noch keine Positionen. Lege sie unter „Positionen“ an oder importiere eine CSV.'),
        kpis: e(),
        alert: e(),
        news: e(),
        events: e(),
      };
    },
    async afternoon() {
      return { depot: e(), indices: e(), groups: e(), morningEvents: e(), usStart: e(), marketNow: e() };
    },
    async evening() {
      return { balance: e(), drivers: e(), news: e(), us: e(), outlook: e(), periods: e() };
    },
  };
}

/** Signed in: real news, events, briefings and prices replace the matching blocks. */
function withLive(base: DataSource): DataSource {
  return {
    ...base,
    async morning(now) {
      const [b, l, m] = await Promise.all([base.morning(now), liveMorning(now), marketMorning(now)]);
      return { ...b, ...m, ...l };
    },
    async afternoon(now) {
      const [b, l, m] = await Promise.all([base.afternoon(now), liveAfternoon(now), marketAfternoon(now)]);
      return { ...b, ...m, ...l };
    },
    async evening(now) {
      const [b, l, m] = await Promise.all([base.evening(now), liveEvening(now), marketEvening(now)]);
      return { ...b, ...m, ...l };
    },
  };
}

const cache = new Map<string, DataSource>();

export function getDataSource(): DataSource {
  const userId = currentSession()?.user.id ?? '';
  const mock = getSettings().showMockData;
  const key = `${userId}|${mock}`;
  let source = cache.get(key);
  if (!source) {
    source = mock ? createMockSource() : createEmptySource();
    if (userId) source = withLive(source);
    cache.set(key, source);
  }
  return source;
}
