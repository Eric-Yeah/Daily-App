// School from the Study App: timetable and substitutions (last Lanis fetch there) and exams.
// The Study App stores the parsed timetable and the substitution list as JSON in public.lanis_snapshots.
import type { DayEntry, Holiday, SchoolDay, UpcomingExam } from '../data/types';
import { holidayOn } from './holidays';

export interface TimetablePeriod {
  period: number;
  start: string;
  end: string;
}
export interface TimetableLesson {
  weekday: number; // 0 = Monday … 4 = Friday
  period: number;
  span: number;
  start: string;
  end: string;
  abbr: string;
}
export interface Timetable {
  validFrom: string | null;
  periods: TimetablePeriod[];
  lessons: TimetableLesson[];
}
export interface Substitution {
  date: string;
  periods: number[];
  kind: 'cancelled' | 'substitute' | 'room' | 'other';
  subject: string | null;
  subjectOld: string | null;
  room: string | null;
  roomOld: string | null;
  substitute: string | null;
  note: string | null;
}
export interface Exam {
  title: string;
  date: string;
  subject: string | null;
}

const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

export function inDaysText(n: number): string {
  if (n <= 0) return 'heute';
  if (n === 1) return 'morgen';
  return `in ${n} Tagen`;
}

function isTimetable(v: unknown): v is Timetable {
  return !!v && Array.isArray((v as Timetable).lessons) && Array.isArray((v as Timetable).periods);
}

const KIND_TEXT: Record<Substitution['kind'], string> = {
  cancelled: 'Entfall',
  substitute: 'Vertretung',
  room: 'Raumänderung',
  other: 'Änderung',
};

/** Lessons (as one line) and substitutions of one day. Nothing during the holidays. */
export function schoolDay(timetable: unknown, substitutions: unknown, day: string, holidays: Holiday[] = []): SchoolDay {
  if (holidayOn(holidays, day)) return { entries: [], end: null };
  const out: DayEntry[] = [];
  let end: string | null = null;

  if (isTimetable(timetable) && weekdayOf(day) <= 4 && !(timetable.validFrom && day < timetable.validFrom)) {
    const lessons = timetable.lessons.filter((l) => l.weekday === weekdayOf(day)).sort((a, b) => a.period - b.period);
    if (lessons.length) {
      const first = lessons[0];
      const last = lessons[lessons.length - 1];
      const count = lessons.reduce((n, l) => n + (l.span || 1), 0);
      end = last.end;
      out.push({ time: first.start, title: 'Schule', sub: `${count} Stunden, bis ${last.end}`, tag: 'Schule' });
    }
  }

  if (Array.isArray(substitutions)) {
    const periods = isTimetable(timetable) ? new Map(timetable.periods.map((p) => [p.period, p.start])) : new Map<number, string>();
    for (const s of substitutions as Substitution[]) {
      if (!s || s.date !== day) continue;
      const first = Math.min(...(s.periods?.length ? s.periods : [0]));
      const subject = s.subject ?? s.subjectOld ?? '';
      const detail =
        s.kind === 'room' && s.room
          ? `Raum ${s.roomOld ? `${s.roomOld} → ` : ''}${s.room}`
          : [s.substitute ? `bei ${s.substitute}` : '', s.note ?? ''].filter(Boolean).join(' · ');
      out.push({
        time: periods.get(first) ?? (first ? `${first}. Std.` : '—'),
        title: `${KIND_TEXT[s.kind] ?? 'Änderung'}${subject ? `: ${subject}` : ''}`,
        sub: detail || 'laut Vertretungsplan',
        tag: 'Vertretung',
      });
    }
  }

  return { entries: out, end };
}

/** Exams from today on, soonest first, at most `maxDays` ahead. */
export function upcomingExams(exams: Exam[], today: string, maxDays: number): UpcomingExam[] {
  return [...exams]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({
      title: e.subject && !e.title.toLowerCase().includes(e.subject.toLowerCase()) ? `${e.subject}: ${e.title}` : e.title,
      date: e.date,
      inDays: daysBetween(today, e.date),
    }))
    .filter((e) => e.inDays >= 0 && e.inDays <= maxDays);
}
