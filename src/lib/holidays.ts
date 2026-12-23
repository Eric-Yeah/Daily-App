// School holidays from the Study App (table public.school_holidays, one list per federal state).
// Daily does not show them: during holidays there are no lessons, and routines that belong to school pause.
import { useEffect, useState } from 'preact/hooks';
import type { Holiday } from '../data/types';
import { currentSession } from './auth';
import { supabase } from './supabase';

export const holidayOn = (list: Holiday[], day: string): Holiday | null => list.find((h) => h.from <= day && day <= h.to) ?? null;

/** The holidays of the state set in the Study App, from today on. Null if they are not available. */
export async function loadHolidays(today: string): Promise<Holiday[] | null> {
  const profile = await supabase().from('profiles').select('federal_state').maybeSingle();
  if (profile.error) return null;
  const state = (profile.data?.federal_state as string | undefined) ?? '';
  const { data, error } = await supabase().from('school_holidays').select('starts_on,ends_on').eq('state', state).gte('ends_on', today).order('starts_on').limit(5);
  return error ? null : (data ?? []).map((r) => ({ from: r.starts_on as string, to: r.ends_on as string }));
}

/** For views that have no school data at hand. Empty without a login or while loading. */
export function useHolidays(today: string): Holiday[] {
  const userId = currentSession()?.user.id;
  const [list, setList] = useState<Holiday[]>([]);
  useEffect(() => {
    let alive = true;
    if (userId) void loadHolidays(today).then((h) => alive && h && setList(h), () => {});
    return () => {
      alive = false;
    };
  }, [userId, today]);
  return list;
}
