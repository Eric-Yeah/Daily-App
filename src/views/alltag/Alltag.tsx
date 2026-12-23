import { AREAS, type AreaProps } from '../../alltag/areas';
import { WeekStrip } from '../../components/Day';
import { Header } from '../../components/Header';
import { useViewData, ViewState } from '../../components/ViewData';
import { getDaySource } from '../../data/daySource';
import { useNow } from '../../lib/clock';
import { momentOf } from '../../lib/relevance';
import { useSettings } from '../../lib/settings';
import { useSubPath } from '../../router';

/** "Alltag" tab: #/alltag (overview) and #/alltag/<area>/… (see alltag/areas.tsx). */
export function AlltagTab() {
  const [id, ...path] = useSubPath();
  const { timeZone } = useSettings();
  const now = useNow();
  const source = getDaySource();
  const view = useViewData('day', () => source.day(now), [source, Math.floor(now.getTime() / 60000)]);
  const props: AreaProps = { data: view.data, source, now, moment: momentOf(now, timeZone) };

  const area = AREAS.find((a) => a.id === id);
  if (area?.Page) {
    if (area.ownFrame) return <area.Page {...props} path={path} />;
    return (
      <main class="page">
        <Header dateLine="Alltag" title={area.title} />
        <ViewState view={view}>
          <area.Page {...props} path={path} />
        </ViewState>
        <a class="button button--secondary button--wide button--link" href="#/alltag">
          Zum Alltag
        </a>
      </main>
    );
  }

  return (
    <main class="page">
      <Header dateLine="Schule, Aufgaben und was sonst ansteht" title="Alltag" />
      <ul class="plain-list areas">
        {AREAS.filter((a) => a.Page).map(({ id: key, title, Status, icon, color }) => (
          <li key={key}>
            <a class="area" href={`#/alltag/${key}`}>
              <span class="area__icon" style={{ background: `var(--area-${color})` }}>
                {icon}
              </span>
              <span class="position-row__main">
                <span class="position-row__name">{title}</span>
                <span class="position-row__sub">{Status && <Status {...props} />}</span>
              </span>
              <svg class="position-row__value--muted" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </a>
          </li>
        ))}
      </ul>
      {view.data?.school.status === 'ok' && <WeekStrip now={now} timeZone={timeZone} exams={view.data.school.data.exams} />}
    </main>
  );
}
