export type DepotSection = 'ueberblick' | 'positionen' | 'news';

const SECTIONS: { key: DepotSection; label: string; href: string }[] = [
  { key: 'ueberblick', label: 'Überblick', href: '#/depot' },
  { key: 'positionen', label: 'Positionen', href: '#/depot/positionen' },
  { key: 'news', label: 'News', href: '#/depot/news' },
];

/** Switches between the three parts of the Depot tab. */
export function DepotNav({ current }: { current: DepotSection }) {
  return (
    <nav class="segmented segmented--nav" aria-label="Bereiche im Depot">
      {SECTIONS.map((s) => (
        <a key={s.key} href={s.href} aria-current={s.key === current ? 'page' : undefined}>
          {s.label}
        </a>
      ))}
    </nav>
  );
}
