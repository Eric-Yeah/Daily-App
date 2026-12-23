import type { ComponentType, JSX } from 'preact';
import { InlineState, SkeletonCard, StateCard } from '../components/Block';
import { CloseDayCard, TaskCard, TrainingCard, useTasks } from '../components/Content';
import { DayCard, ExamCard, NextCard } from '../components/Day';
import { LoanCard } from '../components/Loans';
import { LeaveCard, RoutineCard } from '../components/Trips';
import { isOverdue, useLoans } from '../data/loans';
import { today } from '../data/personal';
import { hasDrive, showOnToday, upcoming, useRoutes, useTrips, worthAsking } from '../data/trips';
import { empty, type DayData, type DaySource } from '../data/types';
import { now as appNow } from '../lib/clock';
import { holidayOn } from '../lib/holidays';
import { examsSoon, nextUp, trainingNow, type Moment } from '../lib/relevance';
import { formatTime } from '../lib/format';
import { useSettings } from '../lib/settings';
import { inDaysText } from '../lib/studyday';
import { LoansPage } from '../views/alltag/Loans';
import { dayWord, TripsPage } from '../views/alltag/Trips';

// The parts of everyday life. Each one is a single entry here: its place in the tab "Alltag", its page, and the
// card for "Heute", which decides by itself whether it matters right now (it renders nothing if not).
// A new part (packing list, subscriptions, evening check …) is one more entry; "Heute" and "Alltag" need no change.

export interface AreaProps {
  data: DayData | undefined; // undefined while loading
  source: DaySource;
  now: Date;
  moment: Moment;
}

export interface Area {
  id: string; // also the address: #/alltag/<id>
  title: string;
  /** Coloured tile in the overview; every area with a page has one. */
  icon?: JSX.Element;
  color?: 'blue' | 'teal' | 'green' | 'orange' | 'violet';
  /** One short line in the overview. */
  Status?: ComponentType<AreaProps>;
  /** The page; an area without one only exists on "Heute". */
  Page?: ComponentType<AreaProps & { path: string[] }>;
  /** The page brings its own header and way back (it has sub pages). */
  ownFrame?: boolean;
  /** Card on "Heute". */
  Today?: ComponentType<AreaProps>;
}

const day = (d: DayData | undefined) => (d?.school.status === 'ok' ? d.school.data : null);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const next = ({ data, moment }: AreaProps) => nextUp(day(data), data?.training.status === 'ok' ? data.training.data : null, moment);

/** When to leave comes first; whatever is next in the day then steps back to a quiet card. */
function NextToday(props: AreaProps) {
  const { data, now } = props;
  const { timeZone } = useSettings();
  const { block, store } = useTrips();
  const soon = block?.status === 'ok' ? upcoming(block.data, now, timeZone, day(data)?.holidays ?? []).filter((u) => worthAsking(u, now)) : [];
  const routeOf = useRoutes(soon.filter((u) => hasDrive(u.trip)), store, now);
  const leaving = soon.filter((u) => showOnToday(u, routeOf(u), now));
  const up = next(props);
  return (
    <>
      {data?.school.status === 'error' && <StateCard title="Schule" message={data.school.message} error />}
      {leaving.map((u, i) =>
        hasDrive(u.trip) ? (
          <LeaveCard key={u.trip.id} up={u} route={routeOf(u)!} now={now} timeZone={timeZone} quiet={i > 0} />
        ) : (
          <RoutineCard key={u.trip.id} up={u} now={now} quiet={i > 0} />
        ),
      )}
      {up && <NextCard up={up} quiet={leaving.length > 0} />}
    </>
  );
}

function ExamsToday({ data, moment }: AreaProps) {
  const s = day(data);
  const exams = s ? examsSoon(s, moment) : [];
  return exams.length > 0 ? <ExamCard exams={exams} /> : null;
}

/** Only while something else is on top; otherwise the training already is the blue card. */
function TrainingToday(props: AreaProps) {
  const { data, moment } = props;
  if (data?.training.status !== 'ok' || !trainingNow(data.training.data, moment) || next(props)?.kind === 'training') return null;
  return <TrainingCard training={data.training.data} />;
}

function SchoolPage({ data }: AreaProps) {
  if (!data) return <SkeletonCard height={200} />;
  if (data.school.status !== 'ok') return <StateCard message={data.school.message} error={data.school.status === 'error'} />;
  const s = data.school.data;
  const free = holidayOn(s.holidays ?? [], today(appNow())) !== null; // nothing about lessons during the holidays
  return (
    <>
      {s.today.entries.length > 0 ? <DayCard title="Heute" entries={s.today.entries} /> : !free && <StateCard title="Heute" message="Kein Unterricht im Stundenplan." />}
      {s.tomorrow.entries.length > 0 && <DayCard title="Morgen" entries={s.tomorrow.entries} />}
      <ExamCard exams={s.exams} />
    </>
  );
}

function SchoolStatus({ data }: AreaProps) {
  const s = day(data);
  if (!s) return null;
  const next = s.exams[0];
  return <>{next ? `${next.title} ${inDaysText(next.inDays)}` : 'Keine Klausur eingetragen'}</>;
}

function TasksStatus({ source }: AreaProps) {
  const block = useTasks(source.tasks);
  if (block?.status !== 'ok') return null;
  const open = block.data.filter((t) => !t.done).length;
  return <>{open ? `${open} offen` : 'Alles erledigt'}</>;
}

function TripsStatus({ now, data }: AreaProps) {
  const { timeZone } = useSettings();
  const { block } = useTrips();
  if (block?.status !== 'ok') return null;
  const [first] = upcoming(block.data, now, timeZone, day(data)?.holidays ?? []);
  return <>{first ? `${first.trip.title}, ${dayWord(first.arrival, now, timeZone)} um ${formatTime(first.arrival, timeZone)}` : 'Noch keine Routine eingetragen'}</>;
}

function LoansStatus() {
  const { block } = useLoans();
  if (block?.status !== 'ok') return null;
  const open = block.data.filter((l) => !l.done);
  const late = open.filter((l) => isOverdue(l, today(appNow()))).length;
  if (!open.length) return <>Nichts offen</>;
  return <>{`${plural(open.length, 'Eintrag', 'Einträge')} offen${late ? `, ${late} überfällig` : ''}`}</>;
}

function TrainingPage({ data }: AreaProps) {
  if (!data) return <SkeletonCard height={260} />;
  if (data.training.status === 'ok') return <TrainingCard training={data.training.data} />;
  return (
    <section class="card">
      <h2>Training</h2>
      <InlineState block={data.training} />
    </section>
  );
}

function TrainingStatus({ data }: AreaProps) {
  if (data?.training.status !== 'ok') return null;
  const t = data.training.data;
  return <>{`${t.dayTitle}, ${plural(t.thisWeek.done, 'Einheit', 'Einheiten')} diese Woche`}</>;
}

/** What "Tag abschließen" says about training: ticked once Overload reported a session today. */
function trainingDone(data: DayData | undefined) {
  if (data?.training.status !== 'ok') return empty<{ label: string; done: boolean }>('');
  const t = data.training.data;
  const done = t.dayTitle === 'Heute trainiert';
  return { status: 'ok' as const, data: { label: done ? `Training erledigt (${t.weekLabel})` : 'Training heute', done } };
}

const icon = (path: string) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** In the order "Heute" and "Alltag" show them. */
export const AREAS: Area[] = [
  { id: 'naechstes', title: 'Als Nächstes', Today: NextToday },
  {
    id: 'abschluss',
    title: 'Tag abschließen',
    Today: ({ data, source, now, moment }) =>
      moment.phase === 'evening' ? <CloseDayCard store={source.tasks} notes={source.notes} day={today(now)} training={trainingDone(data)} /> : null,
  },
  {
    id: 'wann-los', // its card on "Heute" is part of NextToday
    title: 'Wann los',
    icon: icon('M5 16v-4l2-5h10l2 5v4M3.5 16h17M7 19v-3M17 19v-3M5 12h14'),
    color: 'teal',
    Status: TripsStatus,
    Page: ({ path }) => <TripsPage path={path} />,
    ownFrame: true,
  },
  {
    id: 'schule',
    title: 'Schule und Klausuren',
    icon: icon('M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13'),
    color: 'blue',
    Status: SchoolStatus,
    Page: SchoolPage,
  },
  {
    id: 'aufgaben',
    title: 'Aufgaben',
    icon: icon('M4 7l1.5 1.500L8 6M4 16l1.5 1.500L8 15M12 7h8M12 16h8'),
    color: 'green',
    Status: TasksStatus,
    Page: ({ source }) => <TaskCard store={source.tasks} />,
    // In the evening the tasks are part of "Tag abschließen".
    Today: ({ source, moment }) => (moment.phase === 'evening' ? null : <TaskCard store={source.tasks} />),
  },
  { id: 'klausuren', title: 'Klausuren', Today: ExamsToday },
  {
    id: 'training',
    title: 'Training',
    icon: icon('M8 12h8M6 7v10M3.5 9.500v5M18 7v10M20.5 9.500v5'),
    color: 'orange',
    Status: TrainingStatus,
    Page: TrainingPage,
    Today: TrainingToday,
  },
  {
    id: 'verliehen',
    title: 'Verliehen und geschuldet',
    icon: icon('M4 9h14l-4-4M20 15H6l4 4'),
    color: 'violet',
    Status: LoansStatus,
    Page: ({ path }) => <LoansPage path={path} />,
    ownFrame: true,
    Today: () => <LoanCard />,
  },
];
