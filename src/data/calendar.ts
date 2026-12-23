// Keeps "Wann los" and the iCloud calendar "Events" in step (Edge Function "daily-calendar"). The app asks for it on
// opening, when it comes back to the front and after every change. New events of the calendar wait for a yes or no.
// Without a login nothing happens.
import { useEffect, useState } from 'preact/hooks';
import { currentSession } from '../lib/auth';
import { useResync } from '../lib/resync';
import { supabase } from '../lib/supabase';
import { getTripStore, onLocalTripChange } from './trips';

/** A new event of the calendar, not yet taken over. */
export interface Suggestion {
  href: string;
  title: string;
  place: string;
  from: string;
  to: string | null;
  weekdays: number[];
  date: string | null;
  startsOn: string | null;
  endsOn: string | null;
}

export interface CalendarDecision {
  href: string;
  accept: boolean;
  place: string;
  origin: string;
  schoolOnly: boolean;
}

export type CalendarAnswer =
  | { status: 'ok'; skipped: { title: string; reason: string }[]; emptyCalendar: boolean; pending: Suggestion[]; usualStart: string }
  | { status: 'not_set_up' | 'no_calendar' | 'auth' | 'error' };

export interface CalendarState {
  busy: boolean;
  at: number | null; // last run that worked
  answer: CalendarAnswer | null;
}

/** Whatever the function answered; anything unexpected is an error. */
export function readCalendarAnswer(data: unknown): CalendarAnswer {
  const d = data as { status?: unknown; skipped?: unknown; emptyCalendar?: unknown; pending?: unknown; usualStart?: unknown } | null;
  if (d?.status === 'not_set_up' || d?.status === 'no_calendar' || d?.status === 'auth') return { status: d.status };
  if (d?.status !== 'ok') return { status: 'error' };
  const skipped = Array.isArray(d.skipped) ? (d.skipped as { title: string; reason: string }[]) : [];
  const pending = Array.isArray(d.pending) ? (d.pending as Suggestion[]) : [];
  return { status: 'ok', skipped, emptyCalendar: d.emptyCalendar === true, pending, usualStart: typeof d.usualStart === 'string' ? d.usualStart : '' };
}

const MIN_GAP_MS = 60_000;
let state: CalendarState = { busy: false, at: null, answer: null };
let lastRun = 0;
let again = false;
const decisions: CalendarDecision[] = [];
const listeners = new Set<() => void>();
const set = (next: Partial<CalendarState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

/** `force` skips the pause between runs (after a change, a decision, or on the button). */
export async function runCalendarSync(force = false, decide?: CalendarDecision): Promise<void> {
  if (!currentSession()) return;
  if (state.busy) {
    if (decide) decisions.push(decide);
    else again ||= force;
    return;
  }
  // A refused password is not tried again on its own: Apple could lock the account.
  if (!force && (Date.now() - lastRun < MIN_GAP_MS || state.answer?.status === 'auth')) return;
  lastRun = Date.now();
  set({ busy: true });
  let answer: CalendarAnswer = { status: 'error' };
  try {
    const { data, error } = await supabase().functions.invoke('daily-calendar', { body: decide ? { decide } : {} });
    if (!error) answer = readCalendarAnswer(data);
  } catch {
    // offline
  }
  set({ busy: false, answer, at: answer.status === 'ok' ? Date.now() : state.at });
  if (answer.status === 'ok') getTripStore().reload?.();
  const next = decisions.shift();
  if (next) {
    void runCalendarSync(true, next);
  } else if (again) {
    again = false;
    void runCalendarSync(true);
  }
}

/** Runs the sync while the app is open. Call once, when signed in and unlocked. */
export function useCalendarSync(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    void runCalendarSync();
    return onLocalTripChange(() => void runCalendarSync(true));
  }, [active]);
  useResync(() => active && void runCalendarSync());
}

export function useCalendarState(): CalendarState {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return state;
}
