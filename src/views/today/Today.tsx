import { AREAS } from '../../alltag/areas';
import { StaleNote } from '../../components/Block';
import { CalendarSuggestions } from '../../components/CalendarSuggestions';
import { Header, MockBanner, useGreeting } from '../../components/Header';
import { ListenButton } from '../../components/Listen';
import { useViewData, ViewState } from '../../components/ViewData';
import { getDaySource } from '../../data/daySource';
import { currentSession } from '../../lib/auth';
import { useNow } from '../../lib/clock';
import { dayScript } from '../../lib/dayScript';
import { formatDateLong, formatNumber, formatTime } from '../../lib/format';
import { momentOf, type DayPhase } from '../../lib/relevance';
import { useSettings } from '../../lib/settings';

const GREETING: Record<DayPhase, string> = { morning: 'Guten Morgen', day: 'Hallo', evening: 'Guten Abend' };

/** "Heute": one list, each card is only there while it matters (rules in lib/relevance.ts). No finance here. */
export function Today() {
  const { timeZone, displayName, showMockData } = useSettings();
  const now = useNow();
  const moment = momentOf(now, timeZone);
  const source = getDaySource();
  const view = useViewData('day', () => source.day(now), [source, Math.floor(now.getTime() / 60000)]);
  const data = view.data;
  const greeting = GREETING[moment.phase];
  const title = useGreeting(greeting);
  const weather = data?.weather.status === 'ok' ? data.weather.data : null;
  const school = data?.school;
  const staleSince = school?.status === 'ok' && school.stale ? school.asOf : undefined;

  return (
    <main class="page">
      {showMockData && !currentSession() && <MockBanner text="Beispieldaten" />}
      <Header
        dateLine={`${formatDateLong(now, timeZone)} · ${formatTime(now, timeZone)}`}
        title={title}
        pill={weather ? `${formatNumber(weather.tempC)}° · ${weather.text}` : undefined}
      />
      <CalendarSuggestions limit={1} />
      <ViewState view={view}>
        <ListenButton id="day" title="Dein Tag" script={dayScript(data, { now, timeZone, name: displayName }, greeting)} pending={!data} />
        {AREAS.map(({ id, Today: Card }) => Card && <Card key={id} data={data} source={source} now={now} moment={moment} />)}
        {staleSince && <StaleNote asOf={staleSince} />}
      </ViewState>
    </main>
  );
}
