import { formatPct } from '../../lib/format';
import { updateSettings, useSettings } from '../../lib/settings';
import { parseHHMM } from '../../lib/time';

/** Settings that only matter for the Depot. */
export function MarketSettings() {
  const s = useSettings();
  return (
    <section class="card gap-8">
      <h2>Markt</h2>
      <label class="setting">
        <span>
          Handelsende
          <span class="setting__hint">Ab dann zeigt der Überblick die Abendansicht. Xetra: 17:30.</span>
        </span>
        <input
          class="input"
          type="time"
          value={s.tradingEnd}
          onChange={(e) => {
            const v = e.currentTarget.value;
            if (/^\d{2}:\d{2}$/.test(v) && parseHHMM(v) > 12 * 60) updateSettings({ tradingEnd: v });
          }}
        />
      </label>
      <label class="setting">
        <span>
          Verlustschwelle
          <span class="setting__hint">Ab diesem Tagesverlust erscheint eine Position unter „Auffällig“. Pro Position änderbar.</span>
        </span>
        <select
          class="input"
          value={String(s.lossThresholdPct)}
          onChange={(e) => updateSettings({ lossThresholdPct: Number(e.currentTarget.value) })}
        >
          {[-1, -2, -3, -4, -5, -7, -10].map((v) => (
            <option key={v} value={String(v)}>
              {formatPct(v, 0)}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
