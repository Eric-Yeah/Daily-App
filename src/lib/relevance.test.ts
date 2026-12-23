import { describe, expect, it } from 'vitest';
import type { SchoolData, Training } from '../data/types';
import { nextUp, type Moment } from './relevance';

const at = (hhmm: string): Moment => {
  const [h, min] = hhmm.split(':').map(Number);
  const minute = h * 60 + min;
  return { minute, phase: minute < 630 ? 'morning' : minute < 1050 ? 'day' : 'evening' };
};
const lessons = { time: '07:45', title: 'Schule', sub: '6 Stunden, bis 13:00', tag: 'Schule' };
const change = { time: '09:40', title: 'Entfall: Kunst', sub: 'laut Vertretungsplan', tag: 'Vertretung' };
const free = { entries: [], end: null };
const school: SchoolData = { holidays: [], today: { entries: [lessons, change], end: '13:00' }, tomorrow: { entries: [lessons], end: '13:00' }, exams: [] };
const training = { dayTitle: 'Pull-Tag', weekLabel: 'Woche 3', plannedTime: '16:30', last: { name: 'Legs', day: 'Freitag' } } as Training;

describe('nextUp', () => {
  it('counts down to school and lists the changes', () => {
    expect(nextUp(school, training, at('07:30'))).toMatchObject({ when: 'In 15 Min.', title: 'Schule um 07:45', more: [change] });
  });
  it('shows the end while school is on', () => {
    expect(nextUp(school, training, at('12:00'))).toMatchObject({ when: 'Jetzt', title: 'Schule bis 13:00' });
  });
  it('shows training after school, tomorrow in the evening', () => {
    expect(nextUp(school, training, at('14:30'))).toMatchObject({ kind: 'training', title: 'Pull-Tag', sub: 'Woche 3, geplant 16:30' });
    expect(nextUp(school, training, at('18:10'))).toMatchObject({ kind: 'tomorrow', when: 'Morgen', title: 'Schule um 07:45' });
  });
  it('handles a change without a clock time and a day without anything', () => {
    const only: SchoolData = { holidays: [], today: { entries: [{ ...change, time: '1. Std.' }], end: null }, tomorrow: free, exams: [] };
    expect(nextUp(only, null, at('07:30'))).toMatchObject({ when: 'Heute', title: 'Entfall: Kunst' });
    expect(nextUp({ holidays: [], today: free, tomorrow: free, exams: [] }, training, at('10:00'))).toBeNull();
    expect(nextUp(null, null, at('10:00'))).toBeNull();
  });
});
