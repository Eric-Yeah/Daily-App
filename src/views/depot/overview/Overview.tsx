import { useEffect, useState } from 'preact/hooks';
import { MockBanner } from '../../../components/Header';
import { ViewSwitcher } from '../../../components/Segmented';
import { useMarketLive } from '../../../data/market';
import { getDataSource } from '../../../data/source';
import { useNow } from '../../../lib/clock';
import { useSettings } from '../../../lib/settings';
import { pickView, type ViewKey } from '../../../lib/time';
import { DepotNav } from '../DepotNav';
import { Afternoon } from './Afternoon';
import { Evening } from './Evening';
import { Morning } from './Morning';

// A manual switch only lasts for this app session (kept in memory, not in storage).
let manualView: ViewKey | null = null;

/** Depot → Überblick: value, market and news of the day, as morning, afternoon or evening view. */
export function DepotOverview() {
  const settings = useSettings();
  const now = useNow();
  const [view, setView] = useState<ViewKey>(() => manualView ?? pickView(now, settings));

  // Follow the clock (e.g. morning → afternoon at 10:30) unless the user picked a view.
  useEffect(() => {
    if (!manualView) setView(pickView(now, settings));
  }, [now, settings.timeZone, settings.tradingEnd]);

  const choose = (v: ViewKey) => {
    manualView = v;
    setView(v);
  };

  const source = getDataSource();
  const marketLive = useMarketLive();
  const backToNow = () => {
    manualView = null;
    setView(pickView(now, settings));
  };
  const switcher = (
    <>
      <DepotNav current="ueberblick" />
      <ViewSwitcher value={view} current={pickView(now, settings)} onChange={choose} onNow={backToNow} />
    </>
  );
  const banner = source.kind === 'mock' && !marketLive ? <MockBanner /> : null;

  return (
    <main class="page" id="depot-panel" role="tabpanel" aria-labelledby={`tab-${view}`}>
      {banner}
      {view === 'morning' && <Morning source={source} now={now} switcher={switcher} />}
      {view === 'afternoon' && <Afternoon source={source} now={now} switcher={switcher} />}
      {view === 'evening' && <Evening source={source} now={now} switcher={switcher} />}
    </main>
  );
}
