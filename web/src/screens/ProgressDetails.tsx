import type { ReactNode } from 'react';
import type { ProgressView } from '@panel/core';
import { clock, km, num, pace, shortDate } from '../lib/format';
import { Line } from '../ui/charts';
import { PeriodChart } from '../ui/PeriodChart';
import { Kv, Section } from '../ui/SheetParts';
import { LoadDetail, VdotDetail } from './TrainingDetails';

type Running = ProgressView['running'];
type Detail = { title: string; render: (p: ProgressView) => ReactNode };

export function EfficiencyLine({ r }: { r: Running }) {
  return <Line values={r.efficiency.map((p) => p.ef)} labels={r.efficiency.map((p) => shortDate(p.date))} color="#30d158" format={(v) => num(v, 2)} />;
}

function EfficiencyDetail({ r }: { r: Running }) {
  const last = r.efficiency?.at(-1);
  if (!last) return <p className="mut">Hace falta una corrida suave en la calle de 20 minutos o más.</p>;
  return (
    <>
      <div className="big num">{num(last.ef, 2)}</div>
      <div className="mut">Metros por minuto divididos por tu FC media. Si sube, vas más rápido con el mismo pulso: la base aeróbica crece.</div>
      <EfficiencyLine r={r} />
      <Section title="Corrida por corrida">
        {r.efficiency.slice(-10).reverse().map((p, i) => <Kv key={`${p.date}-${i}`} label={shortDate(p.date)}>{num(p.ef, 2)}</Kv>)}
      </Section>
      <p className="mut" style={{ fontSize: 13 }}>Cuentan las suaves en la calle, sin series ni rectas. Mirá la tendencia: el calor, las subidas y caminar una parte bajan el valor de un día.</p>
    </>
  );
}

function PaceAtHrDetail({ r }: { r: Running }) {
  const last = r.paceAt145.at(-1);
  const first = r.paceAt145[0];
  return (
    <>
      <div className="big num">{last ? pace(last.secPerKm) : '—'}</div>
      <div className="mut">Ritmo medio de las corridas a pulso parecido, por mes. Si baja con el mismo pulso, la base aeróbica crece.</div>
      <Line values={r.paceAt145.map((p) => p.secPerKm)} labels={r.paceAt145.map((p) => p.month.slice(5))} color="#30d158" invert format={pace} />
      {first && last && first !== last && (
        <Section title="Mes a mes">
          {r.paceAt145.map((p) => <Kv key={p.month} label={p.month}>{pace(p.secPerKm)}</Kv>)}
        </Section>
      )}
    </>
  );
}

/** A time change as the watch shows it: −1:05 is faster. */
function clockChange(seconds: number): string {
  if (Math.round(seconds) === 0) return 'igual';
  return `${seconds < 0 ? '−' : '+'}${clock(Math.abs(seconds))}`;
}

/** Each distance's predicted time week by week, with how much it changed: faster is down. */
function PredictionsDetail({ r }: { r: Running }) {
  const series = r.predictionSeries ?? [];
  const labels = series.at(-1)?.times.map((t) => t.label) ?? [];
  return (
    <>
      <div className="mut">{r.vdot === null ? 'Hace falta alguna corrida para calcular tu VDOT.' : `Salen de tu VDOT ${num(r.vdot, 1)}, con las tablas de Daniels: es lo que podrías correr hoy descansado y en llano.`}</div>
      {labels.map((label) => {
        const times = series.map((p) => p.times.find((t) => t.label === label)!.seconds);
        const change = times.at(-1)! - times[0]!;
        return (
          <section key={label} className="prediction" role="group" aria-label={label}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div className="h3">{label}</div>
              <div><b className="num">{clock(times.at(-1)!)}</b>{series.length > 1 && <span className="mut num" style={{ marginLeft: 8, color: change < 0 ? 'var(--green)' : undefined }}>{clockChange(change)}</span>}</div>
            </div>
            <Line values={times} labels={series.map((p) => shortDate(p.date))} color="#64d2ff" invert format={clock} />
          </section>
        );
      })}
      {series.length > 1 && <p className="mut3" style={{ marginTop: 8 }}>Cambio desde el {shortDate(series[0]!.date)}.</p>}
    </>
  );
}

function PacesTable({ r }: { r: Running }) {
  return (
    <table className="paces">
      <thead><tr><th>Tipo</th><th>Calle</th><th>Cinta</th><th>Pulso</th></tr></thead>
      <tbody>{r.paces.map((p) => <tr key={p.label}><td>{p.label}</td><td className="num">{p.street}</td><td className="num">{p.treadmill}</td><td className="num">{p.hr}</td></tr>)}</tbody>
    </table>
  );
}

function PacesDetail({ r }: { r: Running }) {
  return (
    <>
      <PacesTable r={r} />
      <p className="mut" style={{ fontSize: 13 }}>Salen de tu VDOT{r.vdot === null ? '' : ` ${num(r.vdot, 1)}`}. Cuando el VDOT sube, los ritmos se actualizan solos.</p>
    </>
  );
}

function KmDetail({ r }: { r: Running }) {
  return (
    <>
      <PeriodChart metric="km" kind="bars" label="Km corridos" color="#0a84ff" format={km} />
      {r.longRunCapKm !== null && <Kv label="La próxima larga puede llegar a">{km(r.longRunCapKm)}</Kv>}
      {r.kmPerWeek.length > 0 && (
        <Section title="Por semana">
          {r.kmPerWeek.slice(-8).reverse().map((w) => <Kv key={w.weekStart} label={`Semana del ${shortDate(w.weekStart)}`}>{km(w.km)}</Kv>)}
        </Section>
      )}
    </>
  );
}

const noVdot = <p className="mut">Hace falta alguna corrida para calcular tu VDOT.</p>;

/** The Progress running cards open the same sheets as Today; keys double as the chat topic. */
export const PROGRESS_DETAILS: Record<string, Detail> = {
  vdot: { title: 'Tu VDOT hoy', render: (p) => (p.running.vdot === null ? noVdot : <VdotDetail vdot={p.running.vdot} goals={p.goals} />) },
  efficiency: { title: 'Eficiencia en zona 2', render: (p) => <EfficiencyDetail r={p.running} /> },
  paceAtHr: { title: 'Ritmo a FC fija', render: (p) => <PaceAtHrDetail r={p.running} /> },
  predictions: { title: 'Predicciones', render: (p) => <PredictionsDetail r={p.running} /> },
  paces: { title: 'Ritmos de entrenamiento', render: (p) => <PacesDetail r={p.running} /> },
  km: { title: 'Km corridos', render: (p) => <KmDetail r={p.running} /> },
  load: { title: 'Tu carga de entrenamiento', render: (p) => <LoadDetail ratio={p.running.load.at(-1)?.ratio ?? null} /> },
};
