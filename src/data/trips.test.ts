import { describe, expect, it } from 'vitest';
import { delayMin, leaveTime, mapsUrl, maxAge, nextArrival, parseTrip, readRouteAnswer, showOnToday, upcoming, weekdaysText, type Drive, type Trip, type TripInput } from './trips';

const TZ = 'Europe/Berlin';
const at = (iso: string) => new Date(iso);
const trip: Trip = { id: 'a', title: 'Beispiel', origin: 'Beispielstraße 1', destination: 'Musterweg 2 & 3', arriveAt: '07:45', weekdays: [1, 2, 3, 4, 5], date: null, bufferMin: 10 };
const drive = (min: number, normal = min): Drive => ({ durationSec: min * 60, staticSec: normal * 60, meters: 1000, approx: false });
const okay = (min: number) => ({ status: 'ok' as const, ...drive(min) });

describe('nextArrival', () => {
  it('is today until the arrival time, then the next chosen day', () => {
    expect(nextArrival(trip, at('2026-10-12T05:00:00Z'), TZ)).toEqual(at('2026-10-12T05:45:00Z')); // Monday
    expect(nextArrival(trip, at('2026-10-12T05:45:00Z'), TZ)).toEqual(at('2026-10-13T05:45:00Z'));
    expect(nextArrival(trip, at('2026-10-16T10:00:00Z'), TZ)).toEqual(at('2026-10-19T05:45:00Z')); // Friday → Monday
  });
  it('finds the same weekday next week', () => {
    expect(nextArrival({ ...trip, weekdays: [1] }, at('2026-10-12T10:00:00Z'), TZ)).toEqual(at('2026-10-19T05:45:00Z'));
  });
  it('keeps the wall clock over the change to winter time (25 October 2026)', () => {
    expect(nextArrival(trip, at('2026-10-24T10:00:00Z'), TZ)).toEqual(at('2026-10-26T06:45:00Z'));
  });
  it('a single day is over after its time', () => {
    const once = { ...trip, weekdays: [], date: '2026-10-20' };
    expect(nextArrival(once, at('2026-10-12T10:00:00Z'), TZ)).toEqual(at('2026-10-20T05:45:00Z'));
    expect(nextArrival(once, at('2026-10-20T06:00:00Z'), TZ)).toBeNull();
    expect(upcoming([once], at('2026-10-21T06:00:00Z'), TZ)).toEqual([]);
  });
});

describe('leaving', () => {
  const u = { trip, arrival: at('2026-10-12T05:45:00Z') };
  it('takes off buffer and drive and rounds down', () => {
    expect(leaveTime(u, drive(24))).toEqual(at('2026-10-12T05:11:00Z'));
    expect(leaveTime(u, { ...drive(24), durationSec: 24 * 60 + 1 })).toEqual(at('2026-10-12T05:10:00Z'));
  });
  it('shows on "Heute" from two hours before leaving', () => {
    expect(showOnToday(u, okay(24), at('2026-10-12T03:10:00Z'))).toBe(false);
    expect(showOnToday(u, okay(24), at('2026-10-12T03:11:00Z'))).toBe(true);
    expect(showOnToday(u, { status: 'no_key' }, at('2026-10-12T05:00:00Z'))).toBe(false);
    expect(showOnToday(u, { status: 'error' }, at('2026-10-12T05:00:00Z'))).toBe(true);
    expect(showOnToday(u, undefined, at('2026-10-12T05:00:00Z'))).toBe(false);
  });
  it('refreshes more often shortly before', () => {
    expect(maxAge(u, okay(24), at('2026-10-12T05:00:00Z'))).toBe(5 * 60_000);
    expect(maxAge(u, okay(24), at('2026-10-11T20:00:00Z'))).toBe(30 * 60_000);
  });
  it('names a delay from 3 minutes on', () => {
    expect(delayMin(drive(24, 18))).toBe(6);
    expect(delayMin(drive(20, 18))).toBe(0);
  });
});

describe('texts and links', () => {
  it('weekdays', () => {
    expect(weekdaysText([5, 1, 2, 3, 4])).toBe('Mo bis Fr');
    expect(weekdaysText([4, 2])).toBe('Di, Do');
    expect(weekdaysText([1, 2, 3, 4, 5, 6, 7])).toBe('täglich');
  });
  it('escapes the address in the link', () => {
    expect(mapsUrl(trip)).toBe('https://www.google.com/maps/dir/?api=1&destination=Musterweg+2+%26+3&travelmode=driving&dir_action=navigate');
  });
  it('takes nothing unexpected for a travel time', () => {
    expect(readRouteAnswer({ status: 'ok' })).toEqual({ status: 'error' });
    expect(readRouteAnswer(null)).toEqual({ status: 'error' });
    expect(readRouteAnswer({ status: 'budget' })).toEqual({ status: 'budget' });
  });
});

describe('parseTrip', () => {
  const input: TripInput = { title: ' Schule ', origin: 'Beispielstraße 1', destination: 'Musterweg 2', arriveAt: '07:45', kind: 'weekly', weekdays: [3, 1], date: '', buffer: '10' };
  it('returns a clean draft', () => {
    expect(parseTrip(input, '2026-10-12').draft).toMatchObject({ title: 'Schule', weekdays: [1, 3], date: null, bufferMin: 10 });
    expect(parseTrip({ ...input, kind: 'once', date: '2026-10-12' }, '2026-10-12').draft).toMatchObject({ weekdays: [], date: '2026-10-12' });
  });
  it('names what is missing', () => {
    expect(Object.keys(parseTrip({ ...input, title: '', origin: 'x', arriveAt: '', weekdays: [], buffer: '121' }, '2026-10-12').errors!)).toEqual(['title', 'origin', 'arriveAt', 'weekdays', 'buffer']);
    expect(parseTrip({ ...input, kind: 'once', date: '2026-10-11' }, '2026-10-12').errors).toHaveProperty('date');
  });
});
