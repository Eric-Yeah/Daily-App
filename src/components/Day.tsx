import type { DayEntry, UpcomingExam } from '../data/types';
import { formatDayShort } from '../lib/format';
import type { NextUp } from '../lib/relevance';
import { inDaysText } from '../lib/studyday';
import { isoDate, zonedParts } from '../lib/time';

/** School and substitutions of one day. */
export function DayCard({ title, entries }: { title: string; entries: DayEntry[] }) {
  return (
    <section class="card">
      <h2>{title}</h2>
      {entries.map((d) => (
        <div key={d.time + d.title} class="day-row">
          <div class="day-row__time">{d.time}</div>
          <div class="day-row__body">
            <span class="day-row__title">{d.title}</span>
            <span class="day-row__sub">{d.sub}</span>
          </div>
          {d.tag !== d.title && <span class="tag tag--small">{d.tag}</span>}
        </div>
      ))}
    </section>
  );
}

export function ExamCard({ exams }: { exams: UpcomingExam[] }) {
  return (
    <section class="card">
      <h2>Klausuren</h2>
      {exams.length === 0 && <p class="block-state">In den nächsten 60 Tagen ist keine Klausur eingetragen.</p>}
      {exams.map((e) => (
        <div key={e.date + e.title} class="day-row">
          <div class="day-row__body">
            <span class="day-row__title">{e.title}</span>
            <span class="day-row__sub">{formatDayShort(new Date(`${e.date}T00:00:00Z`), 'UTC')}</span>
          </div>
          <span class="tag tag--small">{inDaysText(e.inDays)}</span>
        </div>
      ))}
    </section>
  );
}

/** Blue card on top of "Heute": the one thing that comes next. */
export function NextCard({ up, quiet }: { up: NextUp; quiet?: boolean }) {
  return (
    <a class={`hero${quiet ? ' hero--quiet' : ''}`} href={up.kind === 'training' ? '#/alltag/training' : '#/alltag/schule'}>
      <span class="hero__when">{up.when}</span>
      <h2>{up.title}</h2>
      <span class="hero__sub">{up.sub}</span>
      {up.more.map((e) => (
        <span key={e.time + e.title} class="hero__more">
          <strong>{e.title}</strong>
          <span class="hero__sub">
            {e.time}, {e.sub}
          </span>
        </span>
      ))}
    </a>
  );
}

const DAY = 86400000;
const NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Monday to Sunday with a dot on days with an exam. */
export function WeekStrip({ now, timeZone, exams }: { now: Date; timeZone: string; exams: UpcomingExam[] }) {
  const parts = zonedParts(now, timeZone);
  const today = isoDate(parts);
  const monday = Date.parse(`${today}T12:00:00Z`) - (parts.weekday - 1) * DAY;
  const days = NAMES.map((name, i) => ({ name, iso: new Date(monday + i * DAY).toISOString().slice(0, 10) }));
  const inWeek = exams.filter((e) => days.some((d) => d.iso === e.date));
  return (
    <section class="card">
      <h2>Diese Woche</h2>
      <ol class="days">
        {days.map((d) => (
          <li key={d.iso} class={`days__day${d.iso === today ? ' days__day--today' : ''}`} aria-current={d.iso === today ? 'date' : undefined}>
            {d.name}
            <strong>{Number(d.iso.slice(8))}</strong>
            <span class={`days__dot${inWeek.some((e) => e.date === d.iso) ? ' days__dot--exam' : ''}`} />
          </li>
        ))}
      </ol>
      <p class="card-sub">
        {inWeek.length ? inWeek.map((e) => `${e.title} am ${formatDayShort(new Date(`${e.date}T00:00:00Z`), 'UTC')}`).join(', ') : 'Keine Klausur mehr in dieser Woche.'}
      </p>
    </section>
  );
}
