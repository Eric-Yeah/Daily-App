import { describe, expect, it } from 'vitest';

// Lent and borrowed things are private: not for the AI, not read aloud. The database enforces the first part
// (no rights for the Edge Functions, see migration 0016); this fails if the code ever starts to use them there.
const functions = import.meta.glob('../../supabase/functions/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const spoken = import.meta.glob(
  ['../lib/dayScript.ts', '../lib/speech.ts', '../components/Listen.tsx', './source.ts', './types.ts', './live.ts', './market.ts', './day.ts', './daySource.ts'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('loans stay private', () => {
  it('finds the files it is meant to check', () => {
    expect(Object.keys(functions).length).toBeGreaterThan(10);
    expect(Object.keys(spoken)).toHaveLength(9);
  });
  it.each(Object.entries({ ...functions, ...spoken }))('%s does not use them', (_file, code) => {
    expect(code).not.toMatch(/\bloans?\b/i);
  });
});
