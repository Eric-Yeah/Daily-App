// Daily App – Edge Function "daily-route" (Deno).
// Driving time with traffic between two addresses, for "Wann los". Only the signed-in owner may call it. The Google key
// lives only in the Supabase secret DAILY_GOOGLE_ROUTES_API_KEY. Every request to Google is counted in daily.ai_usage
// (model 'google-routes', cost 0) and stops at a monthly cap below the free quota. Addresses are neither stored nor logged.
//
// Called with { origin, destination, target, guessSec }. The logic is routeHandler in _shared/route.ts (route.test.ts).
// Deploy: npx supabase functions deploy daily-route --no-verify-jwt --use-api --project-ref <ref>
import { admin, ownerFromRequest } from '../_shared/admin.ts';
import { routeHandler } from '../_shared/route.ts';
import { monthStart } from '../_shared/tts.ts';

const MODEL = 'google-routes';
const db = admin();

Deno.serve(
  routeHandler({
    owner: (req) => ownerFromRequest(req, db),
    apiKey: () => Deno.env.get('DAILY_GOOGLE_ROUTES_API_KEY'),
    async requestsThisMonth() {
      // Without the counter there is no cap, so a failed read must stop here.
      const { data, error } = await db.from('ai_usage').select('requests').eq('model', MODEL).gte('day', monthStart(new Date()));
      if (error) throw new Error(error.message);
      return (data ?? []).reduce((s: number, r: { requests: number | string }) => s + Number(r.requests), 0);
    },
    async addRequest() {
      const { error } = await db.rpc('ai_usage_add', { p_model: MODEL, p_in: 0, p_out: 0, p_cost: 0, p_purpose: 'drive' });
      if (error) throw new Error(error.message);
    },
    fetch: (input, init) => fetch(input, init),
    now: () => Date.now(),
  }),
);
