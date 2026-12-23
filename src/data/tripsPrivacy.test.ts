import { describe, expect, it } from 'vitest';

// Addresses and travel times are private and, by Google's terms, never read aloud. The database keeps the Edge Functions
// away from the table (migration 0017); this fails if AI or read-aloud code ever starts to use it.
const files = import.meta.glob(
  ['../../supabase/functions/**/*.ts', '../lib/dayScript.ts', '../lib/speech.ts', '../components/Listen.tsx', './types.ts', './day.ts', './daySource.ts'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('trips stay private', () => {
  it('finds the files it is meant to check', () => expect(Object.keys(files).length).toBeGreaterThan(20));
  it.each(Object.entries(files))('%s does not use them', (_file, code) => expect(code).not.toMatch(/\btrips?\b/i));
});
