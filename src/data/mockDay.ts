// MOCK DATA for "Heute" and "Alltag", clearly marked in the UI ("Beispieldaten"). Everything is invented.
import { getSettings } from '../lib/settings';
import { zonedParts } from '../lib/time';
import { ok, type DayNoteStore, type DaySource, type Task, type TaskStore, type Training } from './types';

const EXAMPLE_URL = 'https://example.com/';

function training(now: Date): Training {
  const today = zonedParts(now, getSettings().timeZone).weekday; // 1…7
  const plans = ['Pull', '', 'Push', '', 'Legs', 'Lauf', ''];
  const labels = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];
  return {
    dayTitle: 'Pull-Tag',
    weekLabel: 'Woche 3',
    plannedTime: '16:30',
    lastWeekValue: '4 von 4',
    lastWeekLabel: 'letzte Woche',
    week: labels.map((label, i) => ({
      label,
      plan: plans[i],
      state: i + 1 === today ? 'today' : plans[i] ? 'planned' : 'free',
    })),
    streakWeeks: 3,
    thisWeek: { done: 0, planned: 4 },
    last: { name: 'Legs', day: 'Freitag' },
    url: EXAMPLE_URL,
  };
}

function createMockTasks(): TaskStore {
  let tasks: Task[] = [
    { id: 't1', title: 'Aufgabe eins', done: false },
    { id: 't2', title: 'Aufgabe zwei', done: true },
    { id: 't3', title: 'Aufgabe drei', done: false },
  ];
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    async list() {
      return ok(tasks);
    },
    async add(title) {
      tasks = [...tasks, { id: `t${Date.now()}`, title, done: false }];
      emit();
    },
    async toggle(id, done) {
      tasks = tasks.map((t) => (t.id === id ? { ...t, done } : t));
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function createMockNotes(): DayNoteStore {
  const notes = new Map<string, string>();
  return {
    async get(day) {
      return ok(notes.get(day) ?? '');
    },
    async set(day, note) {
      notes.set(day, note);
      return true;
    },
  };
}

export function createMockDay(): DaySource {
  return {
    tasks: createMockTasks(),
    notes: createMockNotes(),
    async day(now) {
      const weekday = zonedParts(now, getSettings().timeZone).weekday;
      const school = (on: boolean) =>
        on ? { entries: [{ time: '07:45', title: 'Schule', sub: '6 Stunden, bis 13:00', tag: 'Schule' }], end: '13:00' } : { entries: [], end: null };
      const inDays = (n: number) => new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10);
      return {
        weather: ok({ tempC: 14, text: 'bewölkt' }),
        school: ok({
          holidays: [],
          today: school(weekday <= 5),
          tomorrow: school(weekday <= 4 || weekday === 7),
          exams: [
            { title: 'Deutsch-Klausur', date: inDays(3), inDays: 3 },
            { title: 'Mathe-Klausur', date: inDays(12), inDays: 12 },
          ],
        }),
        training: ok(training(now)),
      };
    },
  };
}
