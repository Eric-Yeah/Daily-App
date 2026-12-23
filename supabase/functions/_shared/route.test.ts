import { describe, expect, it, vi } from 'vitest';
import { driveFor, MONTHLY_ROUTE_CAP, parseRouteRequest, readRoute, routeHandler, routesBody, type Drive, type RouteDeps } from './route.ts';

const NOW = Date.parse('2026-10-12T04:00:00Z');
const MIN = 60_000;
const drive = (min: number): Drive => ({ durationSec: min * 60, staticSec: min * 60, meters: 1000, approx: false });
const body = { origin: 'Beispielstraße 1, Musterstadt', destination: 'Musterweg 2, Musterstadt', target: '2026-10-12T05:35:00Z' };

describe('parseRouteRequest', () => {
  it('accepts a normal request', () => {
    expect(parseRouteRequest(body, NOW)).toEqual({ ...body, target: Date.parse(body.target), guessSec: 1800 });
  });
  it('rejects missing, too long and odd values', () => {
    for (const bad of [null, {}, { ...body, origin: ' ' }, { ...body, destination: 'x'.repeat(201) }, { ...body, target: 'morgen' }, { ...body, target: '2028-01-01T00:00:00Z' }, { ...body, target: '2026-10-11T00:00:00Z' }]) {
      expect(parseRouteRequest(bad, NOW)).toBeNull();
    }
  });
});

describe('driveFor', () => {
  it('asks again for the departure that fits the arrival', async () => {
    const query = vi.fn().mockResolvedValueOnce(drive(45)).mockResolvedValueOnce(drive(47));
    expect((await driveFor(NOW + 120 * MIN, 1800, NOW, query))?.durationSec).toBe(47 * 60);
    expect(query.mock.calls).toEqual([[NOW + 90 * MIN], [NOW + 75 * MIN]]);
  });
  it('needs one request when the guess was right', async () => {
    const query = vi.fn().mockResolvedValue(drive(31));
    await driveFor(NOW + 120 * MIN, 1800, NOW, query);
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('asks for "now" when it is time to go or already late', async () => {
    const query = vi.fn().mockResolvedValue(drive(40));
    await driveFor(NOW + 20 * MIN, 1800, NOW, query);
    expect(query.mock.calls).toEqual([[null]]);
  });
});

describe('Google request and answer', () => {
  it('asks for a car with traffic and leaves out a missing departure', () => {
    expect(routesBody(body, NOW)).toMatchObject({ travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', departureTime: '2026-10-12T04:00:00.000Z', origin: { address: body.origin } });
    expect(routesBody(body, null)).not.toHaveProperty('departureTime');
  });
  it('reads durations and rough matches', () => {
    expect(readRoute({ routes: [{ duration: '1500s', staticDuration: '1200s', distanceMeters: 18300 }], geocodingResults: { destination: { partialMatch: true } } })).toEqual({ durationSec: 1500, staticSec: 1200, meters: 18300, approx: true });
    expect(readRoute({})).toBeNull();
  });
});

describe('routeHandler', () => {
  const setup = (over: Partial<RouteDeps> = {}) => {
    const log: string[] = [];
    const deps: RouteDeps = {
      owner: async () => 'u',
      apiKey: () => 'example-key',
      requestsThisMonth: async () => 0,
      addRequest: async () => void log.push('booked'),
      fetch: vi.fn(async () => {
        log.push('google');
        return new Response(JSON.stringify({ routes: [{ duration: '1800s', staticDuration: '1500s', distanceMeters: 20000 }] }));
      }) as unknown as typeof fetch,
      now: () => NOW,
      ...over,
    };
    const call = async (b: unknown = body) => {
      const res = await routeHandler(deps)(new Request('https://example.com', { method: 'POST', body: JSON.stringify(b) }));
      return { code: res.status, data: await res.json() };
    };
    return { deps, log, call };
  };

  it('books before it asks Google', async () => {
    const { call, log } = setup();
    expect((await call()).data).toEqual({ status: 'ok', durationSec: 1800, staticSec: 1500, meters: 20000, approx: false });
    expect(log).toEqual(['booked', 'google']);
  });
  it('asks nothing without owner, key or budget, or when booking fails', async () => {
    const stop = [
      [{ owner: async () => null }, 401],
      [{ apiKey: () => undefined }, 200],
      [{ requestsThisMonth: async () => MONTHLY_ROUTE_CAP - 1 }, 200],
      [{ requestsThisMonth: async () => { throw new Error('db'); } }, 500],
      [{ addRequest: async () => { throw new Error('db'); } }, 200],
    ] as [Partial<RouteDeps>, number][];
    for (const [over, code] of stop) {
      const { call, deps } = setup(over);
      expect((await call()).code).toBe(code);
      expect(deps.fetch).not.toHaveBeenCalled();
    }
  });
  it('never logs or returns an address when Google refuses', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { call } = setup({ fetch: (async () => new Response(JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: `Not found: ${body.origin}` } }), { status: 400 })) as typeof fetch });
    const { data } = await call();
    expect(data).toEqual({ status: 'error', reason: 'google 400 INVALID_ARGUMENT' });
    expect(JSON.stringify(spy.mock.calls)).not.toContain('Beispielstraße');
    spy.mockRestore();
  });
});
