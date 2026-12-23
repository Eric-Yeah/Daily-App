import { useEffect, useState } from 'preact/hooks';

// Hash routing, because GitHub Pages has no SPA fallback for deep links.
export type Route = 'heute' | 'alltag' | 'depot' | 'mehr';
const ROUTES: Route[] = ['heute', 'alltag', 'depot', 'mehr'];

// Addresses from before 0.19 (home-screen links, old notifications, stored briefings) keep working.
const MOVED: [string, string][] = [
  ['news', 'depot/news'],
  ['mehr/verliehen', 'alltag/verliehen'],
];

/** The current address for an old one: "#/news" → "#/depot/news". Others come back unchanged. */
export function canonicalHash(hash: string): string {
  const path = hash.replace(/^#\/?/, '');
  for (const [from, to] of MOVED) {
    if (path === from || path.startsWith(`${from}/`) || path.startsWith(`${from}?`)) return `#/${to}${path.slice(from.length)}`;
  }
  return hash;
}

const currentHash = () => canonicalHash(location.hash);

export function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return (ROUTES as string[]).includes(name) ? (name as Route) : 'heute';
}

/** "#/depot/p/123" → ["depot", "p", "123"] */
export function pathParts(hash: string): string[] {
  return hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
}

function useHash(): string {
  const [hash, setHash] = useState(currentHash);
  useEffect(() => {
    const onChange = () => {
      setHash(currentHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function useRoute(): Route {
  return parseRoute(useHash());
}

/** Sub path below the tab, e.g. ["p", "123"] for "#/depot/p/123". */
export function useSubPath(): string[] {
  return pathParts(useHash()).slice(1);
}

export function go(path: string): void {
  location.hash = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`;
}
