import { describe, expect, it } from 'vitest';
import { empty, ok, type DayData, type Training } from '../data/types';
import { dayScript, type ScriptContext } from './dayScript';
import { examsSoon, momentOf, schoolNow, schoolTomorrow, trainingNow } from './relevance';

const at = (time: string): ScriptContext => ({ now: new Date(`2026-10-12T${time}:00+02:00`), timeZone: 'Europe/Berlin', name: 'Beispiel' });
const moment = (time: string) => momentOf(at(time).now, 'Europe/Berlin');
const school = {
  holidays: [],
  today: { entries: [{ time: '07:45', title: 'Schule', sub: '6 Stunden, bis 13:00', tag: 'Schule' }], end: '13:00' },
  tomorrow: { entries: [{ time: '08:30', title: 'Schule', sub: '4 Stunden, bis 12:00', tag: 'Schule' }], end: '12:00' },
  exams: [
    { title: 'Bio-Test', date: '2026-10-12', inDays: 0 },
    { title: 'Deutsch-Klausur', date: '2026-10-15', inDays: 3 },
    { title: 'Mathe-Klausur', date: '2026-10-16', inDays: 4 },
  ],
};
const training: Training = { dayTitle: 'Heute noch frei', weekLabel: 'zuletzt Gym · Montag', lastWeekValue: '', lastWeekLabel: '', week: [], streakWeeks: 0, thisWeek: { done: 0, planned: null }, last: { name: 'Gym', day: 'Montag' }, url: '' };
const data: DayData = { weather: empty(''), school: ok(school), training: ok(training) };

describe('what "Heute" shows', () => {
  it('has three phases', () => {
    expect(['06:00', '10:29', '10:30', '17:29', '17:30', '23:59'].map((t) => moment(t).phase)).toEqual(['morning', 'morning', 'day', 'day', 'evening', 'evening']);
  });
  it('shows school until the last lesson ends, and tomorrow in the evening', () => {
    expect(schoolNow(school, moment('12:59'))).toHaveLength(1);
    expect(schoolNow(school, moment('13:00'))).toHaveLength(0);
    expect(schoolTomorrow(school, moment('17:29'))).toHaveLength(0);
    expect(schoolTomorrow(school, moment('17:30'))).toHaveLength(1);
  });
  it('shows exams three days ahead, and today only until school is over', () => {
    expect(examsSoon(school, moment('08:00')).map((e) => e.title)).toEqual(['Bio-Test', 'Deutsch-Klausur']);
    expect(examsSoon(school, moment('14:00')).map((e) => e.title)).toEqual(['Deutsch-Klausur']);
  });
  it('shows training from the afternoon on, and only with data', () => {
    expect(trainingNow(training, moment('13:59'))).toBe(false);
    expect(trainingNow(training, moment('14:00'))).toBe(true);
    expect(trainingNow({ ...training, last: null }, moment('15:00'))).toBe(false);
  });
});

describe('dayScript', () => {
  const labels = (time: string) => dayScript(data, at(time), 'Hallo').map((s) => s.label);
  it('reads the same things the screen shows', () => {
    expect(labels('07:00')).toEqual(['Einstieg', 'Schule', 'Klausuren']);
    expect(labels('15:00')).toEqual(['Einstieg', 'Klausuren', 'Training']);
    expect(labels('18:00')).toEqual(['Einstieg', 'Morgen', 'Klausuren', 'Training']);
  });
  it('reads whole sentences', () => {
    const s = dayScript(data, at('07:00'), 'Guten Morgen');
    expect(s[0].text).toBe('Guten Morgen, Beispiel. Hier ist dein Tag, Montag, 12. Oktober.');
    expect(s[1].text).toBe('Heute. Um 07:45: Schule, 6 Stunden, bis 13:00.');
    expect(s[2].text).toBe('Klausuren. Bio-Test heute. Deutsch-Klausur in 3 Tagen.');
  });
  it('is empty without data or when nothing is on', () => {
    expect(dayScript(undefined, at('07:00'), 'Hallo')).toEqual([]);
    expect(dayScript({ weather: empty(''), school: empty(''), training: empty('') }, at('07:00'), 'Hallo')).toEqual([]);
  });
});
