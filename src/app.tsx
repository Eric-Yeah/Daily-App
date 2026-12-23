import { useEffect, useRef, useState } from 'preact/hooks';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SpeechBar } from './components/Listen';
import { TabBar } from './components/TabBar';
import { UpdateBanner, WhatsNew } from './components/Updates';
import { useCalendarSync } from './data/calendar';
import { useAuth } from './lib/auth';
import { closeDepot, useLock } from './lib/lock';
import { useResync } from './lib/resync';
import { pullSettings } from './lib/settingsSync';
import { stopSpeech, useSpeech } from './lib/speech';
import { useRoute } from './router';
import { LockScreen, LoginPage, NoAccessPage } from './views/Access';
import { MoreTab } from './views/Pages';
import { AlltagTab } from './views/alltag/Alltag';
import { DepotTab } from './views/depot/Depot';
import { Today } from './views/today/Today';

export function App() {
  const auth = useAuth();
  const lock = useLock();
  const route = useRoute();
  const speech = useSpeech();

  useCalendarSync(auth.status === 'ready' && !lock.locked);

  // Nothing is read aloud behind the lock or the privacy cover.
  useEffect(() => {
    if (lock.locked || lock.covered || auth.status !== 'ready') stopSpeech();
  }, [lock.locked, lock.covered, auth.status]);

  // Another login starts with a locked Depot.
  useEffect(() => {
    if (auth.status === 'signed-out') closeDepot();
  }, [auth.status]);

  useEffect(() => {
    if (auth.status === 'ready') void pullSettings();
  }, [auth.status === 'ready' ? auth.session.user.id : '']);
  // Settings changed on another device (the phone) arrive when this window gets focus again.
  useResync(() => {
    if (auth.status === 'ready') void pullSettings();
  });

  // Play the reveal animation when the lock (not just the privacy cover) has been lifted.
  const [reveal, setReveal] = useState(false);
  const wasLocked = useRef(lock.locked);
  useEffect(() => {
    if (wasLocked.current && !lock.locked) {
      setReveal(true);
      const t = setTimeout(() => setReveal(false), 900);
      wasLocked.current = lock.locked;
      return () => clearTimeout(t);
    }
    wasLocked.current = lock.locked;
  }, [lock.locked]);

  if (auth.status === 'loading') return <div class="app" aria-busy="true" />;
  if (auth.status === 'signed-out') return <div class="app"><LoginPage /></div>;
  if (auth.status === 'no-access') return <div class="app"><NoAccessPage email={auth.email} reason={auth.reason} /></div>;
  if (auth.status === 'ready' && (lock.locked || lock.covered)) {
    return <div class="app"><LockScreen coverOnly={!lock.locked} /></div>;
  }

  return (
    <div class={`app${reveal ? ' app--reveal' : ''}${speech.status !== 'idle' ? ' app--speaking' : ''}`}>
      <ErrorBoundary resetKey={route}>
        {route === 'heute' && <Today />}
        {route === 'alltag' && <AlltagTab />}
        {route === 'depot' && <DepotTab />}
        {route === 'mehr' && <MoreTab />}
      </ErrorBoundary>
      <SpeechBar />
      <TabBar current={route} />
      <UpdateBanner />
      <WhatsNew />
    </div>
  );
}
