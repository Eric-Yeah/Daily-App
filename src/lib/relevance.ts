// What "Heute" shows right now. Pure rules, so they can be tested; the cards only ask these functions.
import type { DayEntry, SchoolData, Training, UpcomingExam } from '../data/types';
import { formatDuration } from './format';
import { minutesOfDay, parseHHMM, zonedParts } from './time';

export type DayPhase = 'morning' | 'day' | 'evening';

export const EVENING_FROM = '17:30';
export const TRAINING_FROM = '14:00';
export const EXAM_DAYS_AHEAD = 3;
const DAY_FROM = '10:30';

export interface Moment {
  minute: number; // minutes since midnight in the user's time zone
  phase: DayPhase;
}

export function momentOf(now: Date, timeZone: string): Moment {
  const minute = minutesOfDay(zonedParts(now, timeZone));
  return { minute, phase: minute < parseHHMM(DAY_FROM) ? 'morning' : minute < parseHHMM(EVENING_FROM) ? 'day' : 'evening' };
}

/** School today until the last lesson ends; a day with changes but no known end counts until the evening. */
export function schoolNow(s: SchoolData, m: Moment): DayEntry[] {
  const over = s.today.end ? m.minute >= parseHHMM(s.today.end) : m.phase === 'evening';
  return over ? [] : s.today.entries;
}

/** The preview of tomorrow, in the evening. */
export const schoolTomorrow = (s: SchoolData, m: Moment): DayEntry[] => (m.phase === 'evening' ? s.tomorrow.entries : []);

/** Exams of the next days; today's exam is gone once school is over. */
export function examsSoon(s: SchoolData, m: Moment): UpcomingExam[] {
  const over = s.today.end ? m.minute >= parseHHMM(s.today.end) : m.phase === 'evening';
  return s.exams.filter((e) => e.inDays <= EXAM_DAYS_AHEAD && !(e.inDays === 0 && over));
}

/** From the afternoon on, and only if there is any training data. */
export const trainingNow = (t: Training, m: Moment): boolean => m.minute >= parseHHMM(TRAINING_FROM) && t.last !== null;

/** The one thing "Heute" puts on top: school now, school tomorrow (evening) or the training of today. */
export interface NextUp {
  kind: 'school' | 'tomorrow' | 'training';
  when: string;
  title: string;
  sub: string;
  more: DayEntry[]; // changes to the school day
}

const CLOCK = /^\d{1,2}:\d{2}$/;

export function nextUp(school: SchoolData | null, training: Training | null, m: Moment): NextUp | null {
  if (school) {
    const now = schoolNow(school, m);
    const tomorrow = schoolTomorrow(school, m);
    const [first, ...more] = now.length ? now : tomorrow;
    if (first) {
      const at = CLOCK.test(first.time) ? `${first.title} um ${first.time}` : first.title;
      if (!now.length) return { kind: 'tomorrow', when: 'Morgen', title: at, sub: first.sub, more };
      const wait = CLOCK.test(first.time) ? parseHHMM(first.time) - m.minute : 0;
      if (wait > 0) return { kind: 'school', when: `In ${formatDuration(wait)}`, title: at, sub: first.sub, more };
      const end = school.today.end;
      if (end) return { kind: 'school', when: 'Jetzt', title: `Schule bis ${end}`, sub: `Noch ${formatDuration(parseHHMM(end) - m.minute)}`, more };
      return { kind: 'school', when: 'Heute', title: at, sub: first.sub, more };
    }
  }
  if (training && trainingNow(training, m)) {
    const sub = [training.weekLabel, training.plannedTime ? `geplant ${training.plannedTime}` : ''].filter(Boolean).join(', ');
    return { kind: 'training', when: 'Training', title: training.dayTitle, sub, more: [] };
  }
  return null;
}
