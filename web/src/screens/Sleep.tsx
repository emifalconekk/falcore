import type { SleepGoalView, SleepView } from '@panel/core';
import { useApi } from '../lib/api';
import { hoursMinutes, num, shortDate, weekdayShort, whole } from '../lib/format';
import { Bars, Ring, StageBar } from '../ui/charts';
import { SCORE_COLOR } from '../ui/colors';
import { Icon } from '../ui/Icon';
import { Pending, Screen } from '../ui/Screen';
import { SLEEP_GOALS } from '../lib/sleepGoals';

const MET_NAMES = { true: 'cumplida', false: 'no cumplida', null: 'sin datos' } as const;

/** One dot per night of the week: full when met, hollow when not, faint without data. */
function WeekDots({ week }: { week: SleepGoalView['progress']['week'] }) {
  const label = week.map((d) => `${shortDate(d.date)} ${MET_NAMES[String(d.met) as keyof typeof MET_NAMES]}`).join(', ');
  return (
    <svg viewBox="0 0 154 22" style={{ width: 154, marginTop: 8 }} role="img" aria-label={label}>
      {week.map((d, i) => (
        <circle key={d.date} cx={11 + i * 22} cy="11" r="7" fill={d.met ? 'var(--deep)' : 'none'}
          stroke={d.met === null ? 'rgba(255,255,255,.15)' : 'var(--deep)'} strokeWidth="2" strokeDasharray={d.met === null ? '2 3' : undefined} />
      ))}
    </svg>
  );
}

function Goals({ goals }: { goals: SleepGoalView[] }) {
  return (
    <div className="card">
      <div className="kicker"><Icon name="target" small />Metas · últimas 7 noches</div>
      {goals.map((g) => {
        const name = SLEEP_GOALS[g.kind].text(g.target);
        return (
          <div role="group" aria-label={name} key={g.kind} style={{ marginTop: 10 }}>
            <div className="kv"><span>{name}</span><b className="num">{g.progress.met} de {g.progress.nights} noches</b></div>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <WeekDots week={g.progress.week} />
              <span className="mut3">Racha {g.progress.streak}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Sleep() {
  const { data, error, reload } = useApi<SleepView>('/sleep');
  if (!data) return <Screen title="Sueño"><Pending error={error} onRetry={reload} /></Screen>;
  const n = data.lastNight;
  return (
    <Screen title="Sueño">
      {n ? (
        <div className="card">
          <div className="kicker"><Icon name="moon" small />Anoche</div>
          <div className="row" style={{ gap: 16 }}>
            {n.score !== null && <Ring value={n.score} max={100} color={SCORE_COLOR(n.score)} size={84} label={whole(n.score)} />}
            <div>
              {n.hours !== null && <div className="big num" style={{ fontSize: 30 }}>{hoursMinutes(n.hours)}</div>}
              {n.start && n.end && <div className="mut">{n.start} → {n.end}</div>}
            </div>
          </div>
          {n.stages && (
            <>
              <StageBar {...n.stages} />
              <div className="leg">
                <span><i style={{ background: 'var(--deep)' }} />Profundo {hoursMinutes(n.stages.deep)}</span>
                <span><i style={{ background: 'var(--light)' }} />Ligero {hoursMinutes(n.stages.light)}</span>
                <span><i style={{ background: 'var(--rem)' }} />REM {hoursMinutes(n.stages.rem)}</span>
              </div>
            </>
          )}
          <div className="divider" />
          <div className="kv"><span>HRV</span><b className="num">{n.hrv === null ? '—' : whole(n.hrv)} ms</b></div>
          <div className="kv"><span>FC en reposo</span><b className="num">{n.restingHr === null ? '—' : whole(n.restingHr)} lpm</b></div>
        </div>
      ) : <div className="card mut">Todavía no llegó la noche de hoy.</div>}

      {data.goals.length > 0 && <Goals goals={data.goals} />}

      <div className="card focus">
        <div className="kicker"><Icon name="target" small />Plan de horario</div>
        <div className="stat3">
          <div><div className="sv num">{data.schedule.phoneDown}</div><div className="sl">Soltar el celu</div></div>
          <div><div className="sv num">{data.schedule.bedtime}</div><div className="sl">Acostarte</div></div>
          <div><div className="sv num">{data.schedule.wake}</div><div className="sl">Despertador</div></div>
        </div>
        <div className="mut" style={{ marginTop: 10 }}>
          {data.schedule.reachedGoal ? 'Llegaste al horario meta: ahora es sostenerlo.' : 'Se adelanta 20 minutos cada 3 días hasta las 23:30.'}
        </div>
      </div>

      {data.week.length > 0 && (
        <div className="card">
          <div className="kicker"><Icon name="chart" small />Últimos 7 días</div>
          <Bars values={data.week.map((w) => w.score ?? 0)} labels={data.week.map((w) => weekdayShort(w.date))} tips={data.week.map((w) => shortDate(w.date))} color="#b26bff" />
          <div className="stat3" style={{ marginTop: 10 }}>
            <div><div className="sv num">{data.averages.score === null ? '—' : Math.round(data.averages.score)}</div><div className="sl">Puntaje</div></div>
            <div><div className="sv num">{data.averages.hours === null ? '—' : hoursMinutes(data.averages.hours)}</div><div className="sl">Horas</div></div>
            <div><div className="sv num">{data.averages.bedtime ?? '—'}</div><div className="sl">Te dormiste</div></div>
          </div>
        </div>
      )}

      <div className="grid2" style={{ marginBottom: 16 }}>
        <div className="card tile"><div className="lab"><Icon name="sun" small />Racha 08:00</div><div className="val num">{data.streaks.wake}<small>días</small></div></div>
        <div className="card tile"><div className="lab"><Icon name="moon" small />Racha ≥ 80</div><div className="val num">{data.streaks.score}<small>noches</small></div></div>
      </div>

      {data.hrvByScore.good !== null && data.hrvByScore.poor !== null && (
        <div className="card">
          <div className="kicker"><Icon name="pulse" small />Sueño y HRV · 4 semanas</div>
          <div className="kv"><span>Noches de 80 o más</span><b className="num">{num(data.hrvByScore.good)} ms</b></div>
          <div className="kv"><span>Noches de menos de 80</span><b className="num">{num(data.hrvByScore.poor)} ms</b></div>
        </div>
      )}
    </Screen>
  );
}
