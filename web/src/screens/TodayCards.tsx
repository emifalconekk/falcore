// What each Today card shows at a glance. Tapping one opens its sheet (TodayDetails).
import { useId, type ReactNode } from 'react';
import { daysUntil, kgChange, loadZone, nextRace, raceTimeForVdot, weekTotals, type GoalView, type TodayCard, type TodayView } from '@panel/core';
import { CARDS } from '../lib/todayCards';
import { clock, hoursMinutes, num, whole } from '../lib/format';
import { ChangingNumber } from '../ui/ChangingNumber';
import { Gauge, RangeBar, Ring } from '../ui/charts';
import { GOAL_COLORS, SCORE_COLOR, SCORE_LABEL } from '../ui/colors';
import { Icon } from '../ui/Icon';
import { FinishedRunCard } from '../ui/FinishedRunCard';
import { SessionCard } from '../ui/SessionCard';
import { signed } from '../ui/SheetParts';
import { LOAD_READING } from './TrainingDetails';

type Open = (key: string) => void;

const oneDecimal = (n: number) => num(n, 1);
const twoDecimals = (n: number) => num(n, 2);

export const MOVE_SHEET = 'mover';

/** A card that opens its sheet; the label is its name, the numbers its description. */
function DetailCard({ card, onOpen, label, children }: { card: TodayCard; onOpen: Open; label?: string; children: ReactNode }) {
  const id = useId();
  const { name, icon, wide } = CARDS[card];
  return (
    <button type="button" className={wide ? 'card tap' : 'card tile tap'} aria-haspopup="dialog" aria-labelledby={`${id}l`} aria-describedby={`${id}d`} onClick={() => onOpen(card)}>
      <div className={wide ? 'kicker' : 'lab'}><Icon name={icon} small /><span id={`${id}l`}>{label ?? name}</span><Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} /></div>
      <div id={`${id}d`} className={wide ? undefined : 'tile-main'}>{children}</div>
    </button>
  );
}

/** A card with nothing to show today keeps its place, so the layout you chose does not jump around. */
function Empty({ card, text }: { card: TodayCard; text: string }) {
  const { name, icon, wide } = CARDS[card];
  return (
    <div className={wide ? 'card' : 'card tile'}>
      <div className={wide ? 'kicker' : 'lab'}><Icon name={icon} small />{name}</div>
      <div className={wide ? 'mut' : 'mut tile-main'} style={{ marginTop: 4 }}>{text}</div>
    </div>
  );
}

function Vdot({ vdot, goals, open }: { vdot: number; goals: GoalView[]; open: Open }) {
  const races = goals.filter((g) => g.vdotNeeded !== null);
  const top = Math.max(60, ...races.map((g) => Math.ceil(g.vdotNeeded! / 5) * 5 + 5));
  return (
    <DetailCard card="vdot" onOpen={open}>
      <div className="row" style={{ gap: 6 }}>
        <Gauge value={vdot} min={30} max={top} text={num(vdot, 1)} marks={races.map((g, i) => ({ value: g.vdotNeeded!, color: GOAL_COLORS[i % 3]! }))} />
        <div style={{ flex: 1 }}>
          <div className="mut3">5K hoy</div>
          <div style={{ fontSize: 24, fontWeight: 800 }} className="num">{clock(raceTimeForVdot(5000, vdot))}</div>
          {races.map((g, i) => (
            <div key={g.id} style={{ marginTop: i ? 0 : 8, fontSize: 12, fontWeight: 700, color: GOAL_COLORS[i % 3] }}>
              ▍{num(g.vdotNeeded!, 1)} → {g.label}
            </div>
          ))}
        </div>
      </div>
    </DetailCard>
  );
}

function Calories({ c, open }: { c: TodayView['calories']; open: Open }) {
  const id = useId();
  if (c.burned === null) return <Empty card="calories" text="Todavía no hay calorías de hoy." />;
  return (
    <div className="card">
      <button type="button" className="card-hit tap" aria-haspopup="dialog" aria-labelledby={`${id}l`} aria-describedby={`${id}d`} onClick={() => open('calories')}>
        <div className="kicker"><Icon name="flame" small /><span id={`${id}l`}>Calorías quemadas</span><Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} /></div>
        <div className="big num" style={{ fontSize: 30 }} id={`${id}d`}><ChangingNumber value={c.burned} format={whole} /><small>kcal</small></div>
      </button>
    </div>
  );
}

function Week({ week, open }: { week: TodayView['week']; open: Open }) {
  const totals = weekTotals(week);
  const max = Math.max(...week.map((d) => d.km), 1);
  return (
    <DetailCard card="week" onOpen={open}>
      <div className="row" style={{ alignItems: 'flex-end', gap: 16 }}>
        <div>
          <div className="big num" style={{ fontSize: 28 }}><ChangingNumber value={totals.km} format={oneDecimal} /><small>km</small></div>
          <div className="mut">{totals.done} de {totals.planned} del plan{totals.extra > 0 && ` · ${totals.extra} ${totals.extra === 1 ? 'extra' : 'extras'}`}</div>
        </div>
        <div className="week-mini" aria-hidden="true">
          {week.map((d) => (
            <span key={d.date} className={d.status === 'done' || d.km > 0 ? 'on' : d.status === 'planned' ? 'todo' : d.status === 'missed' ? 'miss' : ''}
              style={{ height: `${8 + (d.km / max) * 32}px` }} />
          ))}
        </div>
      </div>
    </DetailCard>
  );
}

function LastRun({ run, open }: { run: NonNullable<TodayView['lastRun']>; open: Open }) {
  return (
    <DetailCard card="lastRun" onOpen={open}>
      <div className="mut" style={{ marginBottom: 4 }}>{run.name}</div>
      <div className="stat3">
        <div><div className="sv num">{num(run.km, 1)}<small>km</small></div><div className="sl">Distancia</div></div>
        {run.paceSecPerKm !== null && <div><div className="sv num">{clock(run.paceSecPerKm)}<small>/km</small></div><div className="sl">Ritmo</div></div>}
        <div><div className="sv num">{run.avgHr === null ? '—' : whole(run.avgHr)}</div><div className="sl">FC media</div></div>
      </div>
      <div className="mut" style={{ marginTop: 8 }}>{run.analyzed ? run.verdict ?? 'Analizada' : 'Sin analizar'}</div>
    </DetailCard>
  );
}

function Race({ data, open }: { data: TodayView; open: Open }) {
  const race = nextRace(data.goals, data.date);
  if (!race) return <Empty card="race" text="Sin carrera por delante." />;
  const days = daysUntil(data.date, race.date!);
  return (
    <DetailCard card="race" onOpen={open}>
      <div className="val num">{days}<small>días</small></div>
      <div className="st mut">{race.label}</div>
    </DetailCard>
  );
}

function Weight({ weight, open }: { weight: TodayView['weight']; open: Open }) {
  const latest = weight.at(-1);
  if (!latest) return <Empty card="weight" text="Sin pesajes todavía." />;
  const month = kgChange(weight, 30);
  return (
    <DetailCard card="weight" onOpen={open}>
      <div className="val num"><ChangingNumber value={latest.kg} format={oneDecimal} /><small>kg</small></div>
      <div className="st mut">{month === null ? 'último pesaje' : `${signed(month, 'kg', 1)} en 30 días`}</div>
    </DetailCard>
  );
}

function Gym({ gym }: { gym: TodayView['gym'] }) {
  if (!gym) return <Empty card="gym" text="Hoy no toca gimnasio." />;
  return (
    <div className="card">
      <div className="kicker"><Icon name="gym" small />Gimnasio · {gym.name}
        {gym.done && <span className="tag t-green" style={{ marginLeft: 'auto' }}>Hecho</span>}
      </div>
      <div className="mut">La rutina y los pesos están en openGym.</div>
    </div>
  );
}

/** The card for one slot of Today. */
export function TodayCardView({ card, data, open }: { card: TodayCard; data: TodayView; open: Open }) {
  const w = data.widgets;
  switch (card) {
    case 'run':
      if (data.upcoming?.finished && data.upcoming.session.activityId) {
        return <FinishedRunCard session={{ ...data.upcoming.session, activityId: data.upcoming.session.activityId }} run={data.upcoming.finished} />;
      }
      return data.upcoming ? (
        <SessionCard session={data.upcoming.session} kicker={`Running · ${data.upcoming.day === 'today' ? 'hoy' : 'mañana'}`}
          bestHour={data.upcoming.day === 'today' ? data.bestHour : null} alerts={data.upcoming.alerts}
          onMove={data.upcoming.moveOptions.length ? () => open(MOVE_SHEET) : undefined} />
      ) : <Empty card="run" text="No hay corrida hoy ni mañana en el plan." />;
    case 'vdot':
      return w.vdot === null ? <Empty card="vdot" text="Hace falta alguna corrida para calcularlo." /> : <Vdot vdot={w.vdot} goals={data.goals} open={open} />;
    case 'sueno':
      return (
        <DetailCard card="sueno" onOpen={open}>
          {w.sleepScore !== null ? (
            <div className="row" style={{ gap: 12 }}>
              <Ring value={w.sleepScore} max={100} color={SCORE_COLOR(w.sleepScore)} label={whole(w.sleepScore)} />
              <div>
                {w.sleepHours !== null && <div style={{ fontSize: 18, fontWeight: 800 }} className="num">{hoursMinutes(w.sleepHours)}</div>}
                <div className="st" style={{ color: SCORE_COLOR(w.sleepScore) }}>{SCORE_LABEL(w.sleepScore)}</div>
              </div>
            </div>
          ) : <div className="val">—</div>}
        </DetailCard>
      );
    case 'battery':
      return (
        <DetailCard card="battery" onOpen={open}>
          <div className="val num">{w.bodyBattery === null ? '—' : <ChangingNumber value={w.bodyBattery} format={whole} />}</div>
          <div className="st mut">máximo de hoy</div>
        </DetailCard>
      );
    case 'hrv':
      return (
        <DetailCard card="hrv" onOpen={open}>
          <div className="val num">{w.hrv === null ? '—' : <ChangingNumber value={w.hrv} format={whole} />}{w.hrv !== null && <small>ms</small>}</div>
          {w.hrvWeekly !== null && <div className="st mut">7 días: {whole(w.hrvWeekly)}</div>}
          {w.hrv !== null && w.hrvRange && <RangeBar value={w.hrv} low={w.hrvRange[0]} high={w.hrvRange[1]} />}
        </DetailCard>
      );
    case 'fc':
      return (
        <DetailCard card="fc" onOpen={open}>
          <div className="val num">{w.restingHr === null ? '—' : <ChangingNumber value={w.restingHr} format={whole} />}{w.restingHr !== null && <small>lpm</small>}</div>
          {w.restingHr !== null && w.restingHrBaseline !== null && (
            <div className="st mut">
              {Math.round(w.restingHr - w.restingHrBaseline) === 0 ? '= promedio 7 días' : `${w.restingHr > w.restingHrBaseline ? '+' : ''}${Math.round(w.restingHr - w.restingHrBaseline)} vs 7 días`}
            </div>
          )}
        </DetailCard>
      );
    case 'gym':
      return <Gym gym={data.gym} />;
    case 'calories':
      return <Calories c={data.calories} open={open} />;
    case 'week':
      return <Week week={data.week ?? []} open={open} />;
    case 'lastRun':
      return data.lastRun ? <LastRun run={data.lastRun} open={open} /> : <Empty card="lastRun" text="Todavía no hay corridas." />;
    case 'race':
      return <Race data={data} open={open} />;
    case 'load': {
      const zone = w.loadRatio === null ? null : LOAD_READING[loadZone(w.loadRatio)];
      return (
        <DetailCard card="load" onOpen={open}>
          <div className="val num">{w.loadRatio === null ? '—' : <ChangingNumber value={w.loadRatio} format={twoDecimals} />}</div>
          <div className="st" style={{ color: zone?.[1] }}>{zone ? zone[0] : 'sin datos'}</div>
        </DetailCard>
      );
    }
    case 'steps':
      return (
        <DetailCard card="steps" onOpen={open}>
          <div className="val num">{w.steps === null ? '—' : <ChangingNumber value={w.steps} format={num} />}</div>
          <div className="st mut">hasta ahora</div>
        </DetailCard>
      );
    case 'weight':
      return <Weight weight={data.weight ?? []} open={open} />;
  }
}
