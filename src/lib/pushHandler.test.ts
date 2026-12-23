import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../../public/push-handler.js', import.meta.url), 'utf8');
const scope = 'https://example.com/Daily-App/';

/** Runs the service worker script with a fake `self`, taps a notification and returns the opened address. */
async function tap(url: unknown, windows: { url: string }[] = []): Promise<string> {
  const handlers: Record<string, (e: unknown) => void> = {};
  let opened = '';
  const self = {
    registration: { scope },
    addEventListener: (name: string, fn: (e: unknown) => void) => (handlers[name] = fn),
    clients: {
      matchAll: async () => windows.map((w) => ({ ...w, focus: () => undefined, navigate: async (to: string) => void (opened = to) })),
      openWindow: async (to: string) => void (opened = to),
    },
  };
  new Function('self', source)(self);
  let done: Promise<unknown> = Promise.resolve();
  handlers.notificationclick({ notification: { close: () => undefined, data: { url } }, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
  return opened;
}

describe('push handler', () => {
  it('opens pages of the app', async () => {
    expect(await tap(`${scope}#news`)).toBe(`${scope}#news`);
    expect(await tap(undefined)).toBe(scope);
    expect(await tap(`${scope}#news`, [{ url: 'https://example.com/other/' }, { url: scope }])).toBe(`${scope}#news`);
  });
  it('never opens another site or another app on the same origin', async () => {
    for (const bad of ['https://evil.example/', '//evil.example', '/other-app/', '../other-app/', 'javascript:alert(1)', 'http://'])
      expect(await tap(bad)).toBe(scope);
  });
});
