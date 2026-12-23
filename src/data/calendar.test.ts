import { describe, expect, it } from 'vitest';
import { readCalendarAnswer } from './calendar';

describe('readCalendarAnswer', () => {
  it('takes the known answers and nothing else', () => {
    expect(readCalendarAnswer({ status: 'ok', skipped: [], emptyCalendar: false, imported: 2 })).toEqual({ status: 'ok', skipped: [], emptyCalendar: false, pending: [], usualStart: '' });
    expect(readCalendarAnswer({ status: 'auth' })).toEqual({ status: 'auth' });
    expect(readCalendarAnswer({ status: 'whatever' })).toEqual({ status: 'error' });
    expect(readCalendarAnswer(null)).toEqual({ status: 'error' });
  });
});
