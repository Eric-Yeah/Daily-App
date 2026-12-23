import { describe, expect, it } from 'vitest';
import { canonicalHash, parseRoute, pathParts } from './router';

describe('old addresses', () => {
  it('lead to the new place', () => {
    expect(canonicalHash('#/news')).toBe('#/depot/news');
    expect(canonicalHash('#/mehr/verliehen/e/12')).toBe('#/alltag/verliehen/e/12');
  });
  it('leaves the others alone', () => {
    for (const h of ['', '#/heute', '#/mehr', '#/depot/news', '#/newsletter']) expect(canonicalHash(h)).toBe(h);
  });
});

describe('routes', () => {
  it('finds the tab and falls back to Heute', () => {
    expect(['#/alltag/training', '#/depot/news', '#/quatsch', ''].map(parseRoute)).toEqual(['alltag', 'depot', 'heute', 'heute']);
    expect(pathParts('#/alltag/verliehen/neu')).toEqual(['alltag', 'verliehen', 'neu']);
  });
});
