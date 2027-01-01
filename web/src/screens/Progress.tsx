import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { GymView, ProgressView } from '@panel/core';
import { useApi } from '../lib/api';
import { km, num, pace, shortDate } from '../lib/format';
import { timeRange } from '../lib/raceRange';
import { Line } from '../ui/charts';
import { Chevron, Icon } from '../ui/Icon';
import { PeriodChart } from '../ui/PeriodChart';
import { Pending, Screen } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { goalSheet, GoalsTab } from './GoalsProgress';
import { GymTab, gymSheet, useGymChat } from './GymProgress';
import { EfficiencyLine, PROGRESS_DETAILS } from './ProgressDetails';
import { RunMapCard, RunMapDetail } from './RunMap';

const PANELS = [
  { value: 'running', label: 'Running' },
  { value: 'gimnasio', label: 'Gimnasio' },
  { value: 'metas', label: 'Metas' },
] as const;
type Panel = (typeof PANELS)[number]['value'];

const MAP = 'mapa';

/** The card's header opens its sheet; the chart below keeps its own period selector. */
function Opens({ sheet, label, open, children }: { sheet: string; label: string; open: (key: string) => void; children: ReactNode }) {
  return (
    <button type="button" className="card-open" aria-haspopup="dialog" aria-label={label} onClick={() => open(sheet)}>
      {children}
    </button>
  );
}

function Running({ r, mapOpen, open }: { r: ProgressView['running']; mapOpen: boolean; open: (key: string) => void }) {
  return (
    <>
      <div className="card">
        <Opens sheet="vdot" label="VDOT" open={open}>
          <div className="card-title">VDOT<Chevron /></div>
          <div className="big">{r.vdot === null ? '—' : num(r.vdot, 1)}</div>
        </Opens>
        <PeriodChart metric="vdot" label="VDOT" format={(v) => num(v, 1)} />
      </div>
      {r.efficiency?.length > 0 && (
        <div className="card">
          <Opens sheet="efficiency" label="Eficiencia en zona 2 · EF" open={open}>
            <div className="card-title">Eficiencia en zona 2 · EF<Chevron /></div>
            <div className="big">{num(r.efficiency.at(-1)!.ef, 2)}</div>
            <div className="mut">Si sube, vas más rápido con el mismo pulso.</div>
          </Opens>
          <EfficiencyLine r={r} />
        </div>
      )}
      {r.paceAt145.length > 0 && (
        <div className="card">
          <Opens sheet="paceAtHr" label="Ritmo a FC fija · por mes" open={open}>
            <div className="card-title">Ritmo a FC fija · por mes<Chevron /></div>
            <div className="mut">Si baja con el mismo pulso, la base aeróbica crece.</div>
          </Opens>
          <Line values={r.paceAt145.map((p) => p.secPerKm)} labels={r.paceAt145.map((p) => p.month.slice(5))} invert format={pace} />
        </div>
      )}
      {r.predictions.length > 0 && (
        <div className="card">
          <Opens sheet="predictions" label="Predicciones · VDOT" open={open}>
            <div className="card-title">Predicciones · VDOT<Chevron /></div>
            {r.predictions.map((p) => <div className="kv" key={p.label}><span>{p.label}</span><b>{timeRange(p.fast ?? p.seconds, p.slow ?? p.seconds)}</b></div>)}
          </Opens>
        </div>
      )}
      {r.paces.length > 0 && (
        <div className="card">
          <Opens sheet="paces" label="Ritmos de entrenamiento" open={open}><div className="card-title">Ritmos de entrenamiento<Chevron /></div></Opens>
          <table>
            <thead><tr><th>Tipo</th><th>Calle</th><th>Cinta</th><th>FC</th></tr></thead>
            <tbody>{r.paces.map((p) => <tr key={p.label}><td><b>{p.label}</b></td><td>{p.street}</td><td>{p.treadmill}</td><td>{p.hr}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="card">
        <Opens sheet="km" label="Km corridos" open={open}><div className="card-title">Km corridos<Chevron /></div></Opens>
        <PeriodChart metric="km" kind="bars" label="Km corridos" format={km} />
        {r.longRunCapKm !== null && <div className="mut3" style={{ marginTop: 6 }}>La próxima larga puede llegar a {num(r.longRunCapKm, 1)} km (+10 % sobre la más larga del mes).</div>}
      </div>
      <RunMapCard covered={mapOpen} onOpen={() => open(MAP)} />
      {r.load.length > 0 && (
        <div className="card">
          <Opens sheet="load" label="Carga aguda vs crónica" open={open}><div className="card-title">Carga aguda vs crónica<Chevron /></div></Opens>
          <Line values={r.load.map((p) => p.ratio ?? 0)} labels={r.load.map((p) => shortDate(p.date))} format={(v) => num(v, 2)}
            band={{ low: 0.8, high: 1.3, text: 'zona tranquila de 0,8 a 1,3' }} />
          <div className="leg"><span><i style={{ background: 'rgba(48,209,88,.45)' }} />Zona tranquila: entre 0,8 y 1,3</span></div>
        </div>
      )}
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
  // The gym detail loads only when the gym tab or one of its sheets is open.
  const goal = detail && data && !shown ? goalSheet(detail, data) : null;
  const gymKey = detail !== null && detail !== MAP && !shown && !goal;
  const gymApi = useApi<GymView>(panel === 'gimnasio' || gymKey ? '/gym' : null);
  const gym = gymKey && gymApi.data ? gymSheet(detail, gymApi.data, openDetail) : null;
  const chatGym = useGymChat();
  const history = <Link to="/actividades" className="chip" aria-label="Historial de actividades"><Icon name="list" small />Historial</Link>;
  return (
    <Screen title="Progreso" action={history}>
      <Segmented label="Sección" value={panel} onChange={setPanel} options={[...PANELS]} style={{ marginBottom: 20 }} />
      {!data ? <Pending error={error} onRetry={reload} /> : panel === 'running' ? <Running r={data.running} mapOpen={detail === MAP} open={openDetail} /> : panel === 'gimnasio' ? <GymTab g={data.gym} gym={gymApi.data} error={gymApi.error} retry={gymApi.reload} open={openDetail} /> : <GoalsTab p={data} open={openDetail} />}
      <Sheet open={shown !== null && data !== undefined} title={shown?.title ?? ''} onClose={closeDetail}>
        {shown && data && shown.render(data)}
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate(`/chat/nueva?pedido=${detail}`)}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
      {/* No chat button here: the coach never gets the routes. */}
      <Sheet open={detail === MAP} title="Mapa de calor" onClose={closeDetail} tall><RunMapDetail /></Sheet>
      <Sheet open={goal !== null} title={goal?.title ?? ''} onClose={closeDetail}>
        {goal?.body}
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate(`/chat/nueva?pedido=${goal!.topic}`)}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
      <Sheet open={gym !== null} title={gym?.title ?? ''} onClose={closeDetail}>
        {gym?.body}
        {gym?.topic && (
          <div className="btns">
            <button type="button" className="btn" onClick={() => chatGym(gym.topic!)}><Icon name="chat" small />Chatear sobre esto</button>
          </div>
        )}
      </Sheet>
    </Screen>
  );
}
