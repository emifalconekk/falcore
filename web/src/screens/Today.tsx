import { useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { loadZone, raceTimeForVdot, type GoalView, type TodayCard, type TodayView } from '@panel/core';
import { api, useApi } from '../lib/api';
import { clock, hoursMinutes, longDate, num, sinceText } from '../lib/format';
import { Gauge, RangeBar, Ring } from '../ui/charts';
import { GOAL_COLORS, SCORE_COLOR, SCORE_LABEL } from '../ui/colors';
import { Icon, type IconName } from '../ui/Icon';
import { Pending, Screen } from '../ui/Screen';
import { SessionCard } from '../ui/SessionCard';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { useTodayCards } from '../lib/todayCards';
import { EditToday } from './EditToday';
import { LOAD_READING, TODAY_DETAILS, type TodayDetail } from './TodayDetails';

function SyncChip({ lastAt, onSynced }: { lastAt: string | null; onSynced: () => void }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const fresh = lastAt !== null && Date.now() - Date.parse(lastAt) < 2 * 3_600_000;
  async function sync() {
    setBusy(true);
    try {
      await api('/sync', { method: 'POST' });
      onSynced();
      toast('Datos de Garmin al día.');
    } catch {
      toast('No se pudo sincronizar. Probá de nuevo en un rato.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="chip" onClick={sync} disabled={busy} aria-busy={busy} aria-label={`Sincronizar Garmin, último hace ${sinceText(lastAt)}`}>
      <span className="dot" style={fresh ? undefined : { background: 'var(--orange)', boxShadow: 'none' }} />
      Garmin · {busy ? 'sincronizando' : sinceText(lastAt)}
      <Icon name="sync" small style={busy ? { animation: 'spin 1s linear infinite' } : undefined} />
    </button>
  );
}

/** A card that opens today's detail in a sheet; the label is its name, the numbers its description. */
function DetailCard({ label, icon, onOpen, wide = false, children }: { label: string; icon: IconName; onOpen: () => void; wide?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <button type="button" className={wide ? 'card tap' : 'card tile tap'} aria-haspopup="dialog" aria-labelledby={`${id}l`} aria-describedby={`${id}d`} onClick={onOpen}>
      <div className={wide ? 'kicker' : 'lab'}><Icon name={icon} small /><span id={`${id}l`}>{label}</span>{wide && <Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} />}</div>
      <div id={`${id}d`}>{children}</div>
    </button>
  );
}

function VdotCard({ vdot, goals, onOpen }: { vdot: number; goals: GoalView[]; onOpen: () => void }) {
  const races = goals.filter((g) => g.vdotNeeded !== null);
  const top = Math.max(60, ...races.map((g) => Math.ceil(g.vdotNeeded! / 5) * 5 + 5));
  return (
    <DetailCard label="VDOT" icon="target" onOpen={onOpen} wide>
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

type Open = (key: TodayDetail) => void;
type W = TodayView['widgets'];

function SleepTile({ w, open }: { w: W; open: Open }) {
  return (
    <DetailCard label="Sueño" icon="moon" onOpen={() => open('sueno')}>
      {w.sleepScore !== null ? (
        <div className="row" style={{ marginTop: 8, gap: 12 }}>
          <Ring value={w.sleepScore} max={100} color={SCORE_COLOR(w.sleepScore)} label={String(w.sleepScore)} />
          <div>
            {w.sleepHours !== null && <div style={{ fontSize: 18, fontWeight: 800 }} className="num">{hoursMinutes(w.sleepHours)}</div>}
            <div className="st" style={{ color: SCORE_COLOR(w.sleepScore) }}>{SCORE_LABEL(w.sleepScore)}</div>
          </div>
        </div>
      ) : <div className="val">—</div>}
    </DetailCard>
  );
}

const BatteryTile = ({ w, open }: { w: W; open: Open }) => (
  <DetailCard label="Body Battery" icon="bat" onOpen={() => open('battery')}>
    <div className="val num">{w.bodyBattery ?? '—'}</div>
    <div className="st mut">máximo de hoy</div>
  </DetailCard>
);

const HrvTile = ({ w, open }: { w: W; open: Open }) => (
  <DetailCard label="HRV" icon="pulse" onOpen={() => open('hrv')}>
    <div className="val num">{w.hrv ?? '—'}{w.hrv !== null && <small>ms</small>}</div>
    {w.hrvWeekly !== null && <div className="st mut">7 días: {w.hrvWeekly}</div>}
    {w.hrv !== null && w.hrvRange && <RangeBar value={w.hrv} low={w.hrvRange[0]} high={w.hrvRange[1]} />}
  </DetailCard>
);

const RestingHrTile = ({ w, open }: { w: W; open: Open }) => (
  <DetailCard label="FC en reposo" icon="heart" onOpen={() => open('fc')}>
    <div className="val num">{w.restingHr ?? '—'}{w.restingHr !== null && <small>lpm</small>}</div>
    {w.restingHr !== null && w.restingHrBaseline !== null && (
      <div className="st mut">
        {Math.round(w.restingHr - w.restingHrBaseline) === 0 ? '= promedio 7 días' : `${w.restingHr > w.restingHrBaseline ? '+' : ''}${Math.round(w.restingHr - w.restingHrBaseline)} vs 7 días`}
      </div>
    )}
  </DetailCard>
);

const LoadTile = ({ w, open }: { w: W; open: Open }) => (
  <DetailCard label="Carga" icon="chart" onOpen={() => open('load')}>
    <div className="val num">{w.loadRatio === null ? '—' : num(w.loadRatio, 2)}</div>
    <div className="st" style={{ color: w.loadRatio === null ? undefined : LOAD_READING[loadZone(w.loadRatio)][1] }}>
      {w.loadRatio === null ? 'sin datos' : LOAD_READING[loadZone(w.loadRatio)][0]}
    </div>
  </DetailCard>
);

const StepsTile = ({ w, open }: { w: W; open: Open }) => (
  <DetailCard label="Pasos" icon="road" onOpen={() => open('steps')}>
    <div className="val num">{w.steps === null ? '—' : num(w.steps)}</div>
    <div className="st mut">hasta ahora</div>
  </DetailCard>
);

const TILES: Partial<Record<TodayCard, (p: { w: W; open: Open }) => ReactNode>> = {
  sueno: SleepTile, battery: BatteryTile, hrv: HrvTile, fc: RestingHrTile, load: LoadTile, steps: StepsTile,
};

function Gym({ gym }: { gym: NonNullable<TodayView['gym']> }) {
  return (
    <div className="card">
      <div className="kicker"><Icon name="gym" small />Gimnasio · {gym.name}
        {gym.done && <span className="tag t-green" style={{ marginLeft: 'auto' }}>Hecho</span>}
      </div>
      <div className="mut">La rutina y los pesos están en openGym.</div>
    </div>
  );
}

/** Wide cards stand alone; consecutive small tiles share a two-column row. */
function Cards({ cards, data, open }: { cards: TodayCard[]; data: TodayView; open: Open }) {
  const wide = (c: TodayCard): ReactNode => {
    switch (c) {
      case 'run': return data.run ? <SessionCard session={data.run} kicker="Running · hoy" bestHour={data.bestHour} /> : <div className="card mut">Hoy no hay corrida en el plan.</div>;
      case 'vdot': return data.widgets.vdot !== null && <VdotCard vdot={data.widgets.vdot} goals={data.goals} onOpen={() => open('vdot')} />;
      case 'gym': return data.gym && <Gym gym={data.gym} />;
      case 'calories': return <Calories c={data.calories} />;
      default: return null;
    }
  };
  const groups: (TodayCard | TodayCard[])[] = [];
  for (const c of cards) {
    const last = groups.at(-1);
    if (!TILES[c]) groups.push(c);
    else if (Array.isArray(last)) last.push(c);
    else groups.push([c]);
  }
  return groups.map((g) => Array.isArray(g)
    ? <div key={g.join()} className="grid2" style={{ marginBottom: 16 }}>{g.map((c) => { const Tile = TILES[c]!; return <Tile key={c} w={data.widgets} open={open} />; })}</div>
    : <div key={g} style={{ display: 'contents' }}>{wide(g)}</div>);
}

function Calories({ c }: { c: TodayView['calories'] }) {
  const navigate = useNavigate();
  if (c.burned === null) return null;
  return (
    <div className="card">
      <div className="kicker"><Icon name="flame" small />Calorías quemadas</div>
      <div className="row" style={{ gap: 16 }}>
        {c.goal !== null && <Ring value={c.burned} max={c.goal} color="#ff9f0a" size={78} />}
        <div style={{ flex: 1 }}>
          <div className="big num" style={{ fontSize: 30 }}>{num(c.burned)}{c.goal !== null && <small>/ {num(c.goal)}</small>}</div>
          {c.goal !== null && c.burned < c.goal && <div className="mut" style={{ marginTop: 4 }}>Faltan {num(c.goal - c.burned)}</div>}
        </div>
      </div>
      {c.suggestWalk && (
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate('/chat/nueva?pedido=caminata')}>Armame una caminata suave</button>
        </div>
      )}
    </div>
  );
}

export function Today() {
  const { data, error, reload } = useApi<TodayView>('/today');
  const [detail, openDetail, closeDetail] = useSheetParam();
  const navigate = useNavigate();
  const [cards, setCards] = useTodayCards();

  const actions = (
    <div className="row" style={{ gap: 4 }}>
      {data && <SyncChip lastAt={data.sync.lastAt} onSynced={reload} />}
      <Link to="/ajustes" className="chip icon" aria-label="Ajustes"><Icon name="gear" /></Link>
    </div>
  );

  if (!data) {
    return (
      <Screen title="Hoy" action={actions}>
        <Pending error={error} onRetry={reload} />
      </Screen>
    );
  }

  const shown = detail && detail in TODAY_DETAILS ? TODAY_DETAILS[detail as TodayDetail] : null;
  return (
    <Screen title="Hoy" kicker={longDate(data.date)} action={actions}>
      {!data.sync.hasToday && <div className="card mut">Todavía no llegaron los datos de hoy de Garmin.</div>}
      {data.weeklySummary && (
        <button type="button" className="card focus tap"
          onClick={() => navigate(data.weeklySummary!.threadId ? `/chat/${data.weeklySummary!.threadId}` : `/chat/semana/${data.weeklySummary!.weekStart}`)}>
          <div className="kicker"><Icon name="spark" small />Resumen de la semana<span className="end">Ver resumen<Icon name="chev" small /></span></div>
          <div className="mut">Cumplimiento, rachas, cómo venís y una cosa a cuidar. Podés charlarlo.</div>
        </button>
      )}
      <Cards cards={cards} data={data} open={openDetail} />
      <div className="edit-open">
        <button type="button" className="chip" aria-haspopup="dialog" onClick={() => openDetail('editar')}><Icon name="edit" small />Editar Hoy</button>
      </div>
      <Sheet open={shown !== null} title={shown?.title ?? ''} onClose={closeDetail}>
        {shown?.render(data)}
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate(`/chat/nueva?pedido=${detail}`)}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
      <Sheet open={detail === 'editar'} title="Editar Hoy" onClose={closeDetail}>
        <EditToday cards={cards} onChange={setCards} />
      </Sheet>
    </Screen>
  );
}
