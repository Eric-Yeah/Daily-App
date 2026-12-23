import { describe, expect, it } from 'vitest';

// Finance belongs only into the Depot tab, behind its lock. This follows every import of "Heute", "Alltag" and the
// read-aloud text and fails if one of them ever reaches a module with depot, price, market or news data.
const files = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const code = new Map(Object.entries(files).map(([k, v]) => [k.startsWith('./') ? `lib/${k.slice(2)}` : k.replace(/^\.\.\//, ''), v]));

const FINANCE = /^(data\/(source|live|market|mock|depot)\.ts|lib\/(portfolio|series|indices|markets|newsFilter|topics|topicsAi)\.ts|components\/(Market|MarketOpen|Wrap|News|NewsDetail)\.tsx|views\/depot\/)/;

function resolve(from: string, spec: string): string | null {
  const parts = from.split('/').slice(0, -1);
  for (const p of spec.split('/')) {
    if (p === '..') parts.pop();
    else if (p !== '.') parts.push(p);
  }
  const path = parts.join('/');
  return [`${path}.ts`, `${path}.tsx`].find((c) => code.has(c)) ?? null;
}

function reach(entry: string): string[] {
  const seen = new Set<string>();
  const todo = [entry];
  while (todo.length) {
    const file = todo.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of code.get(file)!.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
      const next = resolve(file, m[1]);
      if (next) todo.push(next);
    }
  }
  return [...seen];
}

describe('finance stays in the Depot tab', () => {
  it('the check itself works: the Depot does reach finance data', () => {
    expect(reach('views/depot/Depot.tsx').filter((f) => FINANCE.test(f)).length).toBeGreaterThan(10);
  });
  it.each(['views/today/Today.tsx', 'views/alltag/Alltag.tsx', 'lib/dayScript.ts', 'components/Listen.tsx', 'views/Pages.tsx'])('%s reaches none', (entry) => {
    expect(code.has(entry)).toBe(true);
    expect(reach(entry).filter((f) => FINANCE.test(f))).toEqual([]);
  });
  it('nothing in the Depot is read aloud', () => {
    for (const f of [...code.keys()].filter((k) => FINANCE.test(k))) expect(code.get(f), f).not.toMatch(/ListenButton|startSpeech/);
  });
});
