import type { DayData, DayEntry, UpcomingExam } from '../data/types';
import { formatDateLong } from './format';
import { examsSoon, momentOf, schoolNow, schoolTomorrow, trainingNow } from './relevance';
import type { Segment } from './speech';
import { inDaysText } from './studyday';

// The text that is read aloud under "Heute": school, exams and training, the same things the screen shows right now.
// Never finance, tasks or lent things (see privacy.test.ts and loansPrivacy.test.ts): the text goes to Google's voice service.

export interface ScriptContext {
  now: Date;
  timeZone: string;
  name: string;
}

const seg = (label: string, ...parts: string[]): Segment[] => (parts.length ? [{ label, text: parts.join(' ') }] : []);
/** Adds the sentence end if the text has none, so lists read as separate sentences. */
const sentence = (t: string): string => (/[.!?…:]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

const entryLine = (d: DayEntry) => sentence(`${/\d:\d/.test(d.time) ? `Um ${d.time}: ` : ''}${d.title}${d.sub ? `, ${d.sub}` : ''}`);
const examLine = (e: UpcomingExam) => sentence(`${e.title} ${inDaysText(e.inDays)}`);

/** Empty (and so no button) when there is nothing to say beyond the greeting. */
export function dayScript(data: DayData | undefined, c: ScriptContext, greeting: string): Segment[] {
  if (!data) return [];
  const m = momentOf(c.now, c.timeZone);
  const out: Segment[] = [];

  if (data.school.status === 'ok') {
    const s = data.school.data;
    const today = schoolNow(s, m);
    if (today.length) out.push(...seg('Schule', 'Heute.', ...today.map(entryLine)));
    const tomorrow = schoolTomorrow(s, m);
    if (tomorrow.length) out.push(...seg('Morgen', 'Morgen.', ...tomorrow.map(entryLine)));
    const exams = examsSoon(s, m);
    if (exams.length) out.push(...seg('Klausuren', 'Klausuren.', ...exams.map(examLine)));
  }

  if (data.training.status === 'ok' && trainingNow(data.training.data, m)) {
    const t = data.training.data;
    out.push(...seg('Training', `Training: ${sentence(t.dayTitle)}`, sentence(`${t.weekLabel.replace(' · ', ', ')}${t.plannedTime ? `, geplant um ${t.plannedTime}` : ''}`)));
  }

  if (!out.length) return [];
  const who = c.name ? `${greeting}, ${c.name}.` : `${greeting}.`;
  return [...seg('Einstieg', who, `Hier ist dein Tag, ${formatDateLong(c.now, c.timeZone)}.`), ...out];
}
