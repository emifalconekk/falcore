// Sleep against training: three comparisons computed by the panel, each with how many cases it has.
import type { ReactNode } from 'react';
import type { Comparison, SleepTrainingView } from '@panel/core';
import { num, whole } from '../lib/format';
import { Icon, type IconName } from '../ui/Icon';
import { Section } from '../ui/SheetParts';

const VERDICT = {
  clear: 'Diferencia clara',
  unclear: 'Sin diferencia clara',
  few: 'Todavía no hay suficientes casos para comparar',
} as const;

const RULE = 'Un grupo se compara con 5 casos o más. Es "diferencia clara" solo si la distancia entre promedios supera lo que varían normalmente los casos parecidos. No dice qué causa qué.';

function GroupsTable({ c, unit, cases }: { c: Comparison; unit: string; cases: string }) {
  return (
    <>
      <table className="paces">
        <thead><tr><th>Grupo</th><th>Casos</th><th>Promedio</th></tr></thead>
        <tbody>
          {c.groups.map((g) => (
            <tr key={g.label}>
              <td>{g.label}</td>
              <td className="num">{whole(g.n)} {cases}</td>
              <td className="num">{g.mean === null ? 'pocos casos' : `${num(g.mean, g.mean % 1 ? 1 : 0)}${unit}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mut" style={{ marginTop: 8 }}><b>{VERDICT[c.verdict]}</b></div>
    </>
  );
}

function Scatter({ points }: { points: SleepTrainingView['hrv']['points'] }) {
  if (points.length < 2) return null;
  const hrvs = points.map((p) => p.hrv);
  const [lo, hi] = [Math.min(...hrvs), Math.max(...hrvs)];
  const x = (score: number) => 24 + ((score - 40) / 60) * 266;
  const y = (hrv: number) => 100 - ((hrv - lo) / Math.max(hi - lo, 1)) * 88;
  return (
    <svg viewBox="0 0 300 120" style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`Puntaje de cada noche contra la HRV. ${points.length} noches, HRV de ${whole(lo)} a ${whole(hi)} ms.`}>
      <line x1={x(80)} x2={x(80)} y1="6" y2="104" stroke="rgba(255,255,255,.25)" strokeDasharray="3 3" />
      {points.map((p) => <circle key={p.date} cx={x(Math.max(40, p.score))} cy={y(p.hrv)} r="3" fill="#64d2ff" opacity="0.8" />)}
      {[40, 60, 80, 100].map((s) => <text key={s} x={x(s)} y="116" fontSize="9" fill="rgba(235,235,245,.45)" textAnchor="middle">{s}</text>)}
      <text x="4" y="12" fontSize="9" fill="rgba(235,235,245,.45)">{whole(hi)} ms</text>
      <text x="4" y="102" fontSize="9" fill="rgba(235,235,245,.45)">{whole(lo)}</text>
    </svg>
  );
}

type Open = (key: string) => void;

function Card({ label, icon, verdict, open, sheet, children }: { label: string; icon: IconName; verdict: Comparison['verdict']; open: Open; sheet: string; children?: ReactNode }) {
  return (
    <button type="button" className="card tap" aria-haspopup="dialog" aria-label={label} onClick={() => open(sheet)} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
      <div className="kicker"><Icon name={icon} small />{label}<Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} /></div>
      {children}
      <div className="mut">{VERDICT[verdict]}</div>
    </button>
  );
}

export const TRAINING_SHEETS = ['sueno-hrv', 'sueno-entreno', 'sueno-corridas'] as const;

export function TrainingCards({ t, open }: { t: SleepTrainingView; open: Open }) {
  const [good, poor] = t.hrv.byScore.groups;
  return (
    <>
      <div className="grphead"><span>Sueño y entrenamiento</span></div>
      <Card label="Sueño y HRV" icon="pulse" verdict={t.hrv.byScore.verdict} open={open} sheet="sueno-hrv">
        {good?.mean != null && poor?.mean != null && <div className="kv"><span>HRV con 80 o más / menos de 80</span><b className="num">{whole(good.mean)} / {whole(poor.mean)} ms</b></div>}
      </Card>
      <Card label="Sueño después de entrenar" icon="run" verdict={t.afterTraining.byDay.verdict} open={open} sheet="sueno-entreno" />
      <Card label="El sueño en tus corridas" icon="heart" verdict={t.inRuns.easyHr.verdict} open={open} sheet="sueno-corridas" />
    </>
  );
}

export function trainingSheet(key: string, t: SleepTrainingView): { title: string; body: ReactNode } | null {
  if (key === 'sueno-hrv') {
    return {
      title: 'Sueño y HRV',
      body: (
        <>
          <Scatter points={t.hrv.points} />
          <Section title="HRV según cómo dormiste"><GroupsTable c={t.hrv.byScore} unit=" ms" cases="noches" /></Section>
          <p className="mut3">{RULE}</p>
        </>
      ),
    };
  }
  if (key === 'sueno-entreno') {
    return {
      title: 'Sueño después de entrenar',
      body: (
        <>
          <Section title="Puntaje de la noche siguiente, por tipo de día"><GroupsTable c={t.afterTraining.byDay} unit="" cases="días" /></Section>
          <Section title="Por la hora a la que entrenaste"><GroupsTable c={t.afterTraining.byHour} unit="" cases="días" /></Section>
          <p className="mut3">Las corridas fuera del plan quedan afuera del tipo de día: no se sabe qué fueron. {RULE}</p>
        </>
      ),
    };
  }
  if (key === 'sueno-corridas') {
    return {
      title: 'El sueño en tus corridas',
      body: (
        <>
          <Section title="FC media en las suaves a ritmo parecido"><GroupsTable c={t.inRuns.easyHr} unit=" lpm" cases="corridas" /></Section>
          <p className="mut3">Solo suaves del plan, con un ritmo a menos del 7 % del de siempre, según la noche anterior. {RULE}</p>
        </>
      ),
    };
  }
  return null;
}
