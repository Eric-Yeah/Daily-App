import { describe, expect, it } from 'vitest';

// Addresses and travel times are private and, by Google's terms, never read aloud. The database keeps the Edge Functions
// away from the table (migration 0017); this fails if AI or read-aloud code ever starts to use it.
const files = import.meta.glob(
  ['../../supabase/functions/**/*.ts', '../lib/dayScript.ts', '../lib/speech.ts', '../components/Listen.tsx', './types.ts', './day.ts', './daySource.ts'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

// The one exception: "daily-calendar" keeps the routines in step with the owner's own iCloud calendar.
const CALENDAR = /calendar(Sync|Ics|Handler)?(\.test)?\.ts$|daily-calendar|caldav\.ts$/;
const calendar = Object.entries(files).filter(([file]) => CALENDAR.test(file));

describe('trips stay private', () => {
  it('finds the files it is meant to check', () => expect(Object.keys(files).length).toBeGreaterThan(20));
  it.each(calendar)('%s uses no AI and no read-aloud', (_file, code) => expect(code).not.toMatch(/from '\.\/(ai|tts|wrap|briefing)(\.ts)?'|_shared\/(ai|tts|wrap|briefing)\.ts|anthropic|groq|openai/i));
  it.each(Object.entries(files).filter(([file]) => !CALENDAR.test(file)))('%s does not use them', (_file, code) => expect(code).not.toMatch(/\btrips?\b/i));
});
