import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { ProgressView } from '@panel/core';
import { useApi } from '../lib/api';
import { clock, km, num, pace, shortDate } from '../lib/format';
import { Bars, Line } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { PeriodChart } from '../ui/PeriodChart';
import { Pending, Screen } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { PROGRESS_DETAILS } from './ProgressDetails';

const PANELS = [
  { value: 'running', label: 'Running' },
  { value: 'gimnasio', label: 'Gimnasio' },
  { value: 'metas', label: 'Metas' },
] as const;
type Panel = (typeof PANELS)[number]['value'];

/** The card's header opens its sheet; the chart below keeps its own period selector. */
function Opens({ sheet, label, open, children }: { sheet: string; label: string; open: (key: string) => void; children: ReactNode }) {
  return (
    <button type="button" className="card-open" aria-haspopup="dialog" aria-label={label} onClick={() => open(sheet)}>
      {children}
    </button>
  );
}

const chev = <Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} />;

function Running({ r, open }: { r: ProgressView['running']; open: (key: string) => void }) {
  return (
    <>
      <div className="card">
        <Opens sheet="vdot" label="VDOT" open={open}>
          <div className="kicker"><Icon name="target" small />VDOT{chev}</div>
          <div className="big num">{r.vdot === null ? '—' : num(r.vdot, 1)}</div>
        </Opens>
        <PeriodChart metric="vdot" label="VDOT" color="#64d2ff" format={(v) => num(v, 1)} />
      </div>
      {r.paceAt145.length > 0 && (
        <div className="card">
          <Opens sheet="paceAtHr" label="Ritmo a FC fija · por mes" open={open}>
            <div className="kicker"><Icon name="heart" small />Ritmo a FC fija · por mes{chev}</div>
            <div className="mut">Si baja con el mismo pulso, la base aeróbica crece.</div>
          </Opens>
          <Line values={r.paceAt145.map((p) => p.secPerKm)} labels={r.paceAt145.map((p) => p.month.slice(5))} color="#30d158" invert format={pace} />
        </div>
      )}
      {r.predictions.length > 0 && (
        <div className="card">
          <Opens sheet="predictions" label="Predicciones · VDOT" open={open}>
            <div className="kicker"><Icon name="flag" small />Predicciones · VDOT{chev}</div>
            <div className="stat3">{r.predictions.map((p) => <div key={p.label}><div className="sv num">{clock(p.seconds)}</div><div className="sl">{p.label}</div></div>)}</div>
          </Opens>
        </div>
      )}
      {r.paces.length > 0 && (
        <div className="card">
          <Opens sheet="paces" label="Ritmos de entrenamiento" open={open}><div className="kicker"><Icon name="list" small />Ritmos de entrenamiento{chev}</div></Opens>
          <table>
            <thead><tr><th>Tipo</th><th>Calle</th><th>Cinta</th><th>FC</th></tr></thead>
            <tbody>{r.paces.map((p) => <tr key={p.label}><td><b>{p.label}</b></td><td className="num">{p.street}</td><td className="num">{p.treadmill}</td><td className="num">{p.hr}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="card">
        <Opens sheet="km" label="Km corridos" open={open}><div className="kicker"><Icon name="chart" small />Km corridos{chev}</div></Opens>
        <PeriodChart metric="km" kind="bars" label="Km corridos" color="#0a84ff" format={km} />
        {r.longRunCapKm !== null && <div className="mut3" style={{ marginTop: 6 }}>La próxima larga puede llegar a {num(r.longRunCapKm, 1)} km (+10 % sobre la más larga del mes).</div>}
      </div>
      {r.load.length > 0 && (
        <div className="card">
          <Opens sheet="load" label="Carga aguda vs crónica" open={open}><div className="kicker"><Icon name="pulse" small />Carga aguda vs crónica{chev}</div></Opens>
          <Line values={r.load.map((p) => p.ratio ?? 0)} labels={r.load.map((p) => shortDate(p.date))} color="#ff9f0a" format={(v) => num(v, 2)} />
          <div className="mut3">Entre 0,8 y 1,3 es la zona tranquila.</div>
        </div>
      )}
    </>
  );
}

function Gym({ g }: { g: ProgressView['gym'] }) {
  return (
    <>
      <div className="card">
        <div className="kicker"><Icon name="gym" small />Racha · semanas con 4 de 5</div>
        <div className="big num">{g.streak}<small>semanas</small></div>
        <Bars values={g.perWeek.map((w) => w.sessions)} labels={g.perWeek.map((w) => shortDate(w.weekStart).split(' ')[0]!)} tips={g.perWeek.map((w) => `sem. ${shortDate(w.weekStart)}`)} format={(v) => `${v} sesiones`} color="#bf5af2" />
      </div>
      <div className="card list">
        {g.recent.length === 0 && <div className="act mut">Sin sesiones de openGym todavía.</div>}
        {g.recent.map((s) => (
          <div className="act" key={s.id}>
            <div className="aico gym"><Icon name="gym" /></div>
            <div className="ab"><div className="an">{s.name}</div><div className="am">{shortDate(s.date)} · {s.sets} series</div></div>
          </div>
        ))}
      </div>
      <div className="mut3" style={{ margin: '0 4px 16px' }}>Las series por grupo muscular llegan cuando openGym las exponga.</div>
    </>
  );
}

function Goals({ goals }: { goals: ProgressView['goals'] }) {
  return (
    <>
      {goals.map((g) => (
        <div className="card" key={g.id}>
          <div className="kicker"><Icon name="flag" small />{g.label}{g.date && <span className="end" style={{ color: 'var(--tx2)' }}>{shortDate(g.date)}</span>}</div>
          {g.vdotNeeded !== null && (
            <>
              <div className="mut">Pide VDOT {num(g.vdotNeeded, 1)}{g.vdotNow !== null && ` · hoy ${num(g.vdotNow, 1)}`}</div>
              {g.progress !== null && <div className="minibar"><i style={{ width: `${g.progress * 100}%`, background: '#30d158' }} /></div>}
            </>
          )}
        </div>
      ))}
      {goals.length === 0 && <div className="card mut">Sin metas. Se agregan en Ajustes → Metas.</div>}
    </>
  );
}

export function Progress() {
  const { data, error, reload } = useApi<ProgressView>('/progress');
  // The panel lives in the address, so back and reload keep it.
  const [params, setParams] = useSearchParams();
  const panel: Panel = PANELS.find((p) => p.value === params.get('ver'))?.value ?? 'running';
  const setPanel = (value: Panel) => setParams(value === 'running' ? {} : { ver: value }, { replace: true });
  const [detail, openDetail, closeDetail] = useSheetParam();
  const navigate = useNavigate();
  const shown = detail && Object.hasOwn(PROGRESS_DETAILS, detail) ? PROGRESS_DETAILS[detail]! : null;
  const history = <Link to="/actividades" className="chip" aria-label="Historial de actividades"><Icon name="list" small />Historial</Link>;
  return (
    <Screen title="Progreso" action={history}>
      <Segmented label="Sección" value={panel} onChange={setPanel} options={[...PANELS]} style={{ marginBottom: 16 }} />
      {!data ? <Pending error={error} onRetry={reload} /> : panel === 'running' ? <Running r={data.running} open={openDetail} /> : panel === 'gimnasio' ? <Gym g={data.gym} /> : <Goals goals={data.goals} />}
      <Sheet open={shown !== null && data !== undefined} title={shown?.title ?? ''} onClose={closeDetail}>
        {shown && data && shown.render(data)}
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate(`/chat/nueva?pedido=${detail}`)}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
    </Screen>
  );
}
