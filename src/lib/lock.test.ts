import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeDepot, fromBase64Url, lockState, onVisibility, openDepot, shouldLock, toBase64Url } from './lock';

describe('shouldLock', () => {
  const min = 60_000;
  it('locks after the timeout in the background', () => {
    expect(shouldLock(0, 5 * min, 5)).toBe(true);
    expect(shouldLock(0, 5 * min - 1, 5)).toBe(false);
  });
  it('locks on every return with timeout 0', () => {
    expect(shouldLock(1000, 1000, 0)).toBe(true);
  });
  it('does nothing if the app was never hidden', () => {
    expect(shouldLock(null, 10 * min, 5)).toBe(false);
  });
});

describe('base64url', () => {
  it('round-trips bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    const text = toBase64Url(bytes);
    expect(text).not.toMatch(/[+/=]/);
    expect(Array.from(fromBase64Url(text))).toEqual(Array.from(bytes));
  });
});

describe('Depot lock', () => {
  const show = (visibilityState: 'hidden' | 'visible') => {
    vi.stubGlobal('document', { visibilityState });
    onVisibility();
  };
  afterEach(() => {
    closeDepot();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('starts locked, even without Face ID on this device', () => {
    expect(lockState()).toMatchObject({ depotLocked: true, locked: false });
  });
  it('stays open for a short look elsewhere, but is covered meanwhile', () => {
    vi.useFakeTimers();
    openDepot();
    show('hidden');
    expect(lockState()).toMatchObject({ depotLocked: false, depotCovered: true, covered: false });
    vi.advanceTimersByTime(4 * 60_000);
    show('visible');
    expect(lockState()).toMatchObject({ depotLocked: false, depotCovered: false });
  });
  it('locks again after the chosen time in the background (5 minutes)', () => {
    vi.useFakeTimers();
    openDepot();
    show('hidden');
    vi.advanceTimersByTime(5 * 60_000);
    show('visible');
    expect(lockState().depotLocked).toBe(true);
  });
});

describe('whole app', () => {
  const start = async (choice: string | null) => {
    const data: Record<string, string | null> = { 'daily:lock': '{"id":"YQ","createdAt":"2026-10-11"}', 'daily:app-lock': choice };
    vi.stubGlobal('localStorage', { getItem: (k: string) => data[k] ?? null, setItem: () => {}, removeItem: () => {} });
    vi.resetModules();
    return (await import('./lock')).lockState();
  };
  afterEach(() => vi.unstubAllGlobals());

  it('opens without Face ID unless the switch is on; the Depot stays locked', async () => {
    expect(await start(null)).toMatchObject({ locked: false, depotLocked: true });
    expect(await start('0')).toMatchObject({ locked: false, depotLocked: true });
    expect(await start('1')).toMatchObject({ locked: true, depotLocked: true });
  });
});
