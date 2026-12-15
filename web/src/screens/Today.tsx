import { useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { raceTimeForVdot, type GoalView, type TodayView } from '@panel/core';
import { api, useApi } from '../lib/api';
import { clock, hoursMinutes, longDate, num, sinceText } from '../lib/format';
import { Gauge, RangeBar, Ring } from '../ui/charts';
import { GOAL_COLORS, SCORE_COLOR, SCORE_LABEL } from '../ui/colors';
import { Icon, type IconName } from '../ui/Icon';
import { Pending, Screen } from '../ui/Screen';
import { SessionCard } from '../ui/SessionCard';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { TODAY_DETAILS, type TodayDetail } from './TodayDetails';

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

function Tiles({ w, open }: { w: TodayView['widgets']; open: (key: TodayDetail) => void }) {
  return (
    <div className="grid2" style={{ marginBottom: 16 }}>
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
      <DetailCard label="Body Battery" icon="bat" onOpen={() => open('battery')}>
        <div className="val num">{w.bodyBattery ?? '—'}</div>
        <div className="st mut">máximo de hoy</div>
      </DetailCard>
      <DetailCard label="HRV" icon="pulse" onOpen={() => open('hrv')}>
        <div className="val num">{w.hrv ?? '—'}{w.hrv !== null && <small>ms</small>}</div>
        {w.hrvWeekly !== null && <div className="st mut">7 días: {w.hrvWeekly}</div>}
        {w.hrv !== null && w.hrvRange && <RangeBar value={w.hrv} low={w.hrvRange[0]} high={w.hrvRange[1]} />}
      </DetailCard>
      <DetailCard label="FC en reposo" icon="heart" onOpen={() => open('fc')}>
        <div className="val num">{w.restingHr ?? '—'}{w.restingHr !== null && <small>lpm</small>}</div>
        {w.restingHr !== null && w.restingHrBaseline !== null && (
          <div className="st mut">
            {Math.round(w.restingHr - w.restingHrBaseline) === 0 ? '= promedio 7 días' : `${w.restingHr > w.restingHrBaseline ? '+' : ''}${Math.round(w.restingHr - w.restingHrBaseline)} vs 7 días`}
          </div>
        )}
      </DetailCard>
    </div>
  );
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
      {data.run ? <SessionCard session={data.run} kicker="Running · hoy" bestHour={data.bestHour} /> : <div className="card mut">Hoy no hay corrida en el plan.</div>}
      {data.widgets.vdot !== null && <VdotCard vdot={data.widgets.vdot} goals={data.goals} onOpen={() => openDetail('vdot')} />}
      <Tiles w={data.widgets} open={openDetail} />
      {data.gym && (
        <div className="card">
          <div className="kicker"><Icon name="gym" small />Gimnasio · {data.gym.name}
            {data.gym.done && <span className="tag t-green" style={{ marginLeft: 'auto' }}>Hecho</span>}
          </div>
          <div className="mut">La rutina y los pesos están en openGym.</div>
        </div>
      )}
      <Calories c={data.calories} />
      <Sheet open={shown !== null} title={shown?.title ?? ''} onClose={closeDetail}>
        {shown?.render(data)}
      </Sheet>
    </Screen>
  );
}
