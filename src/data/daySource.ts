import { currentSession } from '../lib/auth';
import { getSettings } from '../lib/settings';
import { liveDay } from './day';
import { createMockDay, createMockNotes } from './mockDay';
import { createSupabaseNotes, createSupabaseTasks } from './personal';
import { empty, type DaySource, type TaskStore } from './types';

// Everyday data for "Heute" and "Alltag": school, training, tasks, day notes. Never finance (see lib/privacy.test.ts).

const emptyTasks: TaskStore = {
  async list() {
    return empty('Aufgaben werden ab der Anmeldung gespeichert.');
  },
  async add() {},
  async toggle() {},
  subscribe() {
    return () => {};
  },
};

let cached: { key: string; value: DaySource } | null = null;

export function getDaySource(): DaySource {
  const userId = currentSession()?.user.id;
  const key = userId ?? (getSettings().showMockData ? 'mock' : 'none');
  if (cached?.key !== key) {
    const none = () => empty<never>('Noch keine Datenquelle verbunden.');
    const value: DaySource = userId
      ? { day: liveDay, tasks: createSupabaseTasks(), notes: createSupabaseNotes() }
      : key === 'mock'
        ? createMockDay()
        : { day: async () => ({ weather: none(), school: none(), training: none() }), tasks: emptyTasks, notes: createMockNotes() };
    cached = { key, value };
  }
  return cached.value;
}
