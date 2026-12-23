import { describe, expect, it } from 'vitest';
import { holidayOn } from './holidays';
import { schoolDay } from './studyday';

const holidays = [{ from: '2026-12-23', to: '2027-01-12' }];

describe('school holidays', () => {
  it('counts the first and the last day', () => {
    expect(holidayOn(holidays, '2026-12-22')).toBeNull();
    expect(holidayOn(holidays, '2026-12-23')).not.toBeNull();
    expect(holidayOn(holidays, '2027-01-12')).not.toBeNull();
    expect(holidayOn(holidays, '2027-01-13')).toBeNull();
  });

  it('has no lessons and no substitutions on holidays', () => {
    const timetable = { validFrom: null, periods: [], lessons: [1, 2].map((weekday) => ({ weekday, period: 1, span: 1, start: '07:45', end: '08:30', abbr: 'M' })) };
    const subs = [{ date: '2026-12-23', periods: [1], kind: 'cancelled', subject: 'M', subjectOld: null, room: null, roomOld: null, substitute: null, note: null }];
    expect(schoolDay(timetable, subs, '2026-12-22', holidays).end).toBe('08:30');
    expect(schoolDay(timetable, subs, '2026-12-23', holidays)).toEqual({ entries: [], end: null });
  });
});
