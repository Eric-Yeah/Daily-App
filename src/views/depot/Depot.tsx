import { useAuth } from '../../lib/auth';
import { useLock } from '../../lib/lock';
import { useSubPath } from '../../router';
import { LockScreen } from '../Access';
import { DepotHome } from './DepotHome';
import { GroupsPage } from './GroupsPage';
import { ImportPage } from './ImportPage';
import { NewsPage } from './News';
import { DepotOverview } from './overview/Overview';
import { PositionFormPage } from './PositionForm';

/**
 * Depot tab, always behind its own lock: nothing below is rendered or loaded before it was opened.
 * (Local demo mode has no login and only invented data, so there is nothing to lock.)
 */
export function DepotTab() {
  const auth = useAuth();
  const lock = useLock();
  if (auth.status !== 'disabled' && lock.depotLocked) return <LockScreen key="lock" scope="depot" />;
  const covered = auth.status !== 'disabled' && lock.depotCovered;
  return (
    <>
      {covered && <LockScreen key="cover" scope="depot" coverOnly />}
      {/* Only hidden while covered, so a half-filled form survives a short look at another app. */}
      <div style={{ display: covered ? 'none' : 'contents' }}>
        <DepotPages />
      </div>
    </>
  );
}

/** #/depot, #/depot/positionen, #/depot/news, #/depot/neu, #/depot/p/<id>, #/depot/gruppen, #/depot/import */
function DepotPages() {
  const [first, second] = useSubPath();
  if (first === 'positionen') return <DepotHome />;
  if (first === 'news') return <NewsPage />;
  if (first === 'neu') return <PositionFormPage />;
  if (first === 'p' && second) return <PositionFormPage id={second} />;
  if (first === 'gruppen') return <GroupsPage />;
  if (first === 'import') return <ImportPage />;
  return <DepotOverview />;
}
