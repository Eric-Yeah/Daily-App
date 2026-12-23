// Daily App – Edge Function "daily-calendar" (Deno).
// Keeps "Wann los" and the iCloud calendar "Events" in step. Only the signed-in owner may call it. The Apple ID and
// its app-specific password live only in the Supabase secrets DAILY_ICLOUD_USER and DAILY_ICLOUD_APP_PASSWORD.
// The database is read and written with the owner's own login (Row Level Security), not with the service role.
//
// The logic is in _shared/calendarSync.ts (calendarSync.test.ts).
// Deploy: npx supabase functions deploy daily-calendar --no-verify-jwt --use-api --project-ref <ref>
import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { admin, ownerFromRequest } from '../_shared/admin.ts';
import { calendarHandler } from '../_shared/calendarHandler.ts';
import type { CalendarDb } from '../_shared/calendarSync.ts';

const service = admin();
const COLUMNS = 'id,title,origin,destination,arrive_at,end_at,weekdays,trip_date,buffer_min,school_only,starts_on,ends_on,skip_dates';

function check<T>({ data, error }: { data: T; error: { code?: string } | null }): T {
  if (error) throw new Error(`db ${error.code ?? ''}`);
  return data;
}

Deno.serve(
  calendarHandler({
    async owner(req) {
      if (!(await ownerFromRequest(req, service))) return null;
      const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        auth: { persistSession: false },
        db: { schema: 'daily' },
        global: { headers: { Authorization: req.headers.get('authorization')! } },
      });
      const rows: CalendarDb = {
        routines: async () => check(await db.from('trips').select(COLUMNS).order('created_at')) ?? [],
        saveRoutine: async (r) => void check(await db.from('trips').upsert(r)),
        deleteRoutine: async (id) => void check(await db.from('trips').delete().eq('id', id)),
        links: async () => check(await db.from('calendar_links').select('href,instance,trip_id,etag,snap,rejected')) ?? [],
        saveLink: async (l) => void check(await db.from('calendar_links').upsert({ rejected: false, ...l }, { onConflict: 'user_id,href,instance' })),
        deleteLink: async (href, instance) => void check(await db.from('calendar_links').delete().eq('href', href).eq('instance', instance)),
      };
      return rows;
    },
    account() {
      const user = Deno.env.get('DAILY_ICLOUD_USER');
      const password = Deno.env.get('DAILY_ICLOUD_APP_PASSWORD');
      return user && password ? { user, password } : null;
    },
    fetch: (input, init) => fetch(input, init),
    now: () => Date.now(),
  }),
);
