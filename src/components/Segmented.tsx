import type { ViewKey } from '../lib/time';

const VIEWS: { key: ViewKey; label: string }[] = [
  {
    key: 'morning',
    label: 'Morgen',
  },
  {
    key: 'afternoon',
    label: 'Mittag/Nachmittag',
  },
  {
    key: 'evening',
    label: 'Abend',
  },
];

interface Props {
  value: ViewKey; // the view being shown
  current: ViewKey; // the view that matches the clock right now
  onChange: (v: ViewKey) => void;
  onNow: () => void; // back to the clock-driven view
}

export function ViewSwitcher({ value, current, onChange, onNow }: Props) {
  // Tabs pattern: only the selected tab is in the tab order, the arrow keys (and Home/End) move between tabs.
  const onKeyDown = (e: KeyboardEvent) => {
    const i = VIEWS.findIndex((v) => v.key === value);
    const next =
      e.key === 'ArrowRight' ? (i + 1) % VIEWS.length : e.key === 'ArrowLeft' ? (i + VIEWS.length - 1) % VIEWS.length : e.key === 'Home' ? 0 : e.key === 'End' ? VIEWS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(VIEWS[next].key);
    document.getElementById(`tab-${VIEWS[next].key}`)?.focus();
  };
  const currentLabel = VIEWS.find((v) => v.key === current)?.label ?? '';
  return (
    <div class="view-switcher">
      <div class="segmented segmented--views" role="tablist" aria-label="Tagesansicht" onKeyDown={onKeyDown}>
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            id={`tab-${v.key}`}
            data-view={v.key}
            data-now={current === v.key ? 'true' : undefined}
            aria-selected={value === v.key}
            tabIndex={value === v.key ? 0 : -1}
            aria-controls="depot-panel"
            onClick={() => onChange(v.key)}
          >
            <span>{v.label}</span>
            {current === v.key && <span class="segmented__now" title="Das ist jetzt" role="img" aria-label="aktuell" />}
          </button>
        ))}
      </div>
      {value !== current && (
        <button class="view-switcher__now" type="button" onClick={onNow}>
          <span class="segmented__now" aria-hidden="true" />
          Jetzt ist {currentLabel} · zurück zu jetzt
        </button>
      )}
    </div>
  );
}
