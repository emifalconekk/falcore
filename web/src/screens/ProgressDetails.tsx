import type { ReactNode } from 'react';
import type { ProgressView } from '@panel/core';
import { clock, km, num, pace, shortDate } from '../lib/format';
import { Line } from '../ui/charts';
import { PeriodChart } from '../ui/PeriodChart';
import { Kv, Section } from '../ui/SheetParts';
import { LoadDetail, VdotDetail } from './TrainingDetails';

type Running = ProgressView['running'];
type Detail = { title: string; render: (p: ProgressView) => ReactNode };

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

function PredictionsDetail({ r }: { r: Running }) {
  return (
    <>
      <div className="stat3">{r.predictions.map((p) => <div key={p.label}><div className="sv num">{clock(p.seconds)}</div><div className="sl">{p.label}</div></div>)}</div>
      <div className="mut" style={{ marginTop: 8 }}>{r.vdot === null ? 'Hace falta alguna corrida para calcular tu VDOT.' : `Salen de tu VDOT ${num(r.vdot, 1)}, con las tablas de Daniels: es lo que podrías correr hoy descansado y en llano.`}</div>
      <Section title="Cómo viene el VDOT">
        <PeriodChart metric="vdot" label="VDOT" color="#64d2ff" format={(v) => num(v, 1)} />
      </Section>
      {r.paces.length > 0 && <Section title="Los ritmos que implica"><PacesTable r={r} /></Section>}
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
      <p className="mut" style={{ fontSize: 13 }}>Salen de tu VDOT{r.vdot === null ? '' : ` ${num(r.vdot, 1)}`}.. Cuando el VDOT sube, los ritmos se actualizan solos.</p>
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
  paceAtHr: { title: 'Ritmo a FC fija', render: (p) => <PaceAtHrDetail r={p.running} /> },
  predictions: { title: 'Predicciones', render: (p) => <PredictionsDetail r={p.running} /> },
  paces: { title: 'Ritmos de entrenamiento', render: (p) => <PacesDetail r={p.running} /> },
  km: { title: 'Km corridos', render: (p) => <KmDetail r={p.running} /> },
  load: { title: 'Tu carga de entrenamiento', render: (p) => <LoadDetail ratio={p.running.load.at(-1)?.ratio ?? null} /> },
};
