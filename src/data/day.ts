// Real everyday data, read with the owner's login (RLS): training and school from the Study App tables.
// Finance data is in live.ts and market.ts and must never be imported here (see lib/privacy.test.ts).
import { loadHolidays } from '../lib/holidays';
import { getSettings } from '../lib/settings';
import { schoolDay, upcomingExams, type Exam } from '../lib/studyday';
import { supabase } from '../lib/supabase';
import { isoDate, zonedParts } from '../lib/time';
import { buildTraining, type FitnessDay } from '../lib/training';
import { empty, failed, ok, type Block, type DayData, type SchoolData, type Training } from './types';

const DAY = 86400000;
const EXAM_DAYS = 60;

const todayIso = (now: Date): string => isoDate(zonedParts(now, getSettings().timeZone));
const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

async function training(now: Date): Promise<Block<Training>> {
  const today = todayIso(now);
  const from = addDays(today, -120);
  const { data, error } = await supabase().from('fitness_daily').select('date,sessions,minutes,kinds').gte('date', from);
  if (error) return failed('Trainingsdaten gerade nicht verfügbar.');
  return ok(buildTraining((data ?? []) as FitnessDay[], today));
}

async function school(now: Date): Promise<Block<SchoolData>> {
  const today = todayIso(now);
  const [free, snap, ex] = await Promise.all([
    loadHolidays(today),
    supabase().from('lanis_snapshots').select('kind,data'),
    supabase().from('exams').select('title,date,subjects(name)').gte('date', today).lte('date', addDays(today, EXAM_DAYS)),
  ]);
  if (snap.error || ex.error) return failed('Daten aus der Study App gerade nicht verfügbar.');
  const timetable = snap.data.find((s) => s.kind === 'timetable')?.data ?? null;
  const subs = snap.data.find((s) => s.kind === 'substitutions')?.data ?? null;
  const exams: Exam[] = ex.data.map((e) => {
    const subj = (e as { subjects: { name: string } | { name: string }[] | null }).subjects;
    const name = Array.isArray(subj) ? subj[0]?.name : subj?.name;
    return { title: e.title as string, date: e.date as string, subject: name ?? null };
  });
  return ok({
    holidays: free,
    today: schoolDay(timetable, subs, today, free ?? []),
    tomorrow: schoolDay(timetable, subs, addDays(today, 1), free ?? []),
    exams: upcomingExams(exams, today, EXAM_DAYS),
  });
}

export async function liveDay(now: Date): Promise<DayData> {
  const [s, t] = await Promise.all([school(now), training(now)]);
  return { weather: empty('Wetter ist noch nicht verbunden.'), school: s, training: t };
}
