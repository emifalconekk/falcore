import type { SleepGoalView, SleepView } from '@panel/core';
import { useNavigate } from 'react-router';
import { useApi } from '../lib/api';
import { hoursMinutes, num, shortDate, weekdayShort, whole } from '../lib/format';
import { Ring, SleepWindows, StageBar } from '../ui/charts';
import { SCORE_COLOR } from '../ui/colors';
import { Icon } from '../ui/Icon';
import { Pending, Screen } from '../ui/Screen';
import { SLEEP_GOALS } from '../lib/sleepGoals';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { WeekDots } from '../ui/WeekDots';
import { NightSheet, TrendSheet } from './SleepSheets';

const chev = <Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} />;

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
  const [detail, openDetail, closeDetail] = useSheetParam();
  const navigate = useNavigate();
  if (!data) return <Screen title="Sueño"><Pending error={error} onRetry={reload} /></Screen>;
  const n = data.lastNight;
  const nightOpen = detail === 'noche' && n !== null;
  return (
    <Screen title="Sueño">
      {n ? (
        <button type="button" className="card tap" aria-haspopup="dialog" aria-label="Anoche" onClick={() => openDetail('noche')} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
          <div className="kicker"><Icon name="moon" small />Anoche{chev}</div>
          <div className="row" style={{ gap: 16 }}>
            {n.score !== null && <Ring value={n.score} max={100} color={SCORE_COLOR(n.score)} size={84} label={whole(n.score)} />}
            <div>
              {n.hours !== null && <div className="big num" style={{ fontSize: 30 }}>{hoursMinutes(n.hours)}</div>}
              {n.start && n.end && <div className="mut">{n.start} → {n.end}</div>}
            </div>
          </div>
          {n.stages && <StageBar {...n.stages} />}
          <div className="divider" />
          <div className="kv"><span>HRV</span><b className="num">{n.hrv === null ? '—' : whole(n.hrv)} ms</b></div>
          <div className="kv"><span>FC en reposo</span><b className="num">{n.restingHr === null ? '—' : whole(n.restingHr)} lpm</b></div>
        </button>
      ) : <div className="card mut">Todavía no llegó la noche de hoy.</div>}

      {data.goals.length > 0 && <Goals goals={data.goals} />}

      <button type="button" className="card tap" aria-haspopup="dialog" aria-label="Últimos 7 días" onClick={() => openDetail('tendencia')} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
        <div className="kicker"><Icon name="chart" small />Últimos 7 días{chev}</div>
        {data.week.length === 0 ? <div className="mut">Todavía no hay noches esta semana.</div> : (
          <>
            <SleepWindows label="Horarios de los últimos 7 días" labels={data.week.map((w) => weekdayShort(w.date))} nights={data.week.map((w) => ({ bed: w.start, wake: w.end }))} />
            <div className="stat3" style={{ marginTop: 10 }}>
              <div><div className="sv num">{data.averages.score === null ? '—' : Math.round(data.averages.score)}</div><div className="sl">Puntaje</div></div>
              <div><div className="sv num">{data.averages.hours === null ? '—' : hoursMinutes(data.averages.hours)}</div><div className="sl">Horas</div></div>
              <div><div className="sv num">{data.averages.bedtime ?? '—'}</div><div className="sl">Te dormiste</div></div>
            </div>
          </>
        )}
      </button>

      {data.hrvByScore.good !== null && data.hrvByScore.poor !== null && (
        <div className="card">
          <div className="kicker"><Icon name="pulse" small />Sueño y HRV · 4 semanas</div>
          <div className="kv"><span>Noches de 80 o más</span><b className="num">{num(data.hrvByScore.good)} ms</b></div>
          <div className="kv"><span>Noches de menos de 80</span><b className="num">{num(data.hrvByScore.poor)} ms</b></div>
        </div>
      )}

      <Sheet open={nightOpen} title={n ? `Noche del ${shortDate(n.date)}` : ''} onClose={closeDetail}>
        {n && <NightSheet n={n} ranges={data.ranges} />}
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate(`/chat/nueva?pedido=${encodeURIComponent(`noche:${n?.date}`)}`)}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
      <Sheet open={detail === 'tendencia'} title="Cómo venís durmiendo" onClose={closeDetail}>
        <TrendSheet data={data} />
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate('/chat/nueva?pedido=sueno')}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
    </Screen>
  );
}
