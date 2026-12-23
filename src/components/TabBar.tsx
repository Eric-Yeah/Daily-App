import type { Route } from '../router';

const ICON = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;

const TABS: { route: Route; label: string; icon: preact.JSX.Element }[] = [
  {
    route: 'heute',
    label: 'Heute',
    icon: (
      <svg {...ICON}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2V4M12 20V22M2 12H4M20 12H22" />
      </svg>
    ),
  },
  {
    route: 'alltag',
    label: 'Alltag',
    icon: (
      <svg {...ICON}>
        <path d="M4 7l1.5 1.5L8 6M4 16l1.5 1.5L8 15M12 7h8M12 16h8" />
      </svg>
    ),
  },
  {
    route: 'depot',
    label: 'Depot',
    icon: (
      <svg {...ICON}>
        <path d="M3 18 L9 11 L13 15 L21 6" />
      </svg>
    ),
  },
  {
    route: 'mehr',
    label: 'Mehr',
    icon: (
      <svg {...ICON}>
        <circle cx="5" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="19" cy="12" r="1.5" />
      </svg>
    ),
  },
];

export function TabBar({ current }: { current: Route }) {
  return (
    <nav class="tabbar" aria-label="Hauptnavigation">
      {TABS.map((t) => (
        <a key={t.route} href={`#/${t.route}`} aria-current={current === t.route ? 'page' : undefined}>
          {t.icon}
          {t.label}
        </a>
      ))}
    </nav>
  );
}
