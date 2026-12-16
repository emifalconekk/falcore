// Sleep against training: three comparisons computed by the panel, each with how many cases it has.
import type { ReactNode } from 'react';
import type { Comparison, SleepTrainingView } from '@panel/core';
import { num, shortDate, whole } from '../lib/format';
import { AXIS_TEXT, AXIS_TITLE, ScrubMark, useScrub } from '../ui/charts';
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

const AXIS = 'rgba(235,235,245,.45)';

/** Each night: its score across, its HRV up. The finger picks the night closest in score. */
function Scatter({ points }: { points: SleepTrainingView['hrv']['points'] }) {
  const sorted = [...points].sort((a, b) => a.score - b.score);
  const hrvs = sorted.map((p) => p.hrv);
  const [lo, hi] = [Math.min(...hrvs), Math.max(...hrvs)];
  const x = (score: number) => 34 + ((Math.max(40, score) - 40) / 60) * 256;
  const y = (hrv: number) => 100 - ((hrv - lo) / Math.max(hi - lo, 1)) * 76;
  const { ref, index } = useScrub(sorted.map((p) => x(p.score)));
  if (points.length < 2) return null;
  const picked = index === null ? null : sorted[index]!;
  return (
    <svg ref={ref} className="scrub" viewBox="0 0 300 140" style={{ width: '100%', marginTop: 8 }} role="img"
      aria-label={`Puntaje de cada noche contra la HRV de la mañana. ${points.length} noches, HRV de ${whole(lo)} a ${whole(hi)} ms.`}>
      <line x1={x(80)} x2={x(80)} y1="20" y2="104" stroke="rgba(255,255,255,.25)" strokeDasharray="3 3" />
      <text x={x(80) + 4} y="28" fontSize={AXIS_TEXT} fill={AXIS}>80</text>
      {sorted.map((p, i) => <circle key={p.date} cx={x(p.score)} cy={y(p.hrv)} r={i === index ? 5 : 3} fill="#64d2ff" opacity={index === null || i === index ? 0.9 : 0.4} />)}
      {[40, 60, 80, 100].map((s) => <text key={s} className="axis-value" x={x(s)} y="116" fontSize={AXIS_TEXT} fill={AXIS} textAnchor={s === 100 ? 'end' : 'middle'}>{s}</text>)}
      <text x="162" y="134" fontSize={AXIS_TITLE} fill={AXIS} textAnchor="middle">Puntaje de la noche</text>
      <text className="axis-value" x="30" y={y(hi) + 3} fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">{whole(hi)}</text>
      <text className="axis-value" x="30" y={y(lo) + 3} fontSize={AXIS_TEXT} fill={AXIS} textAnchor="end">{whole(lo)}</text>
      <text x="0" y="62" fontSize={AXIS_TITLE} fill={AXIS} transform="rotate(-90 8 62)" textAnchor="middle">HRV (ms)</text>
      {picked && <ScrubMark x={x(picked.score)} y={y(picked.hrv)} text={`${shortDate(picked.date)} · puntaje ${picked.score} · ${whole(picked.hrv)} ms`} bottom={104} />}
    </svg>
  );
}

/** One sentence with what the comparison says, the numbers first. */
function hrvConclusion(c: Comparison): string {
  const [good, poor] = c.groups;
  if (c.verdict === 'few' || good?.mean == null || poor?.mean == null) return 'Todavía no hay suficientes noches para comparar tu HRV según cómo dormiste.';
  const gap = Math.round(good.mean - poor.mean);
  const direction = gap >= 0 ? `${whole(gap)} ms más` : `${whole(-gap)} ms menos`;
  const sure = c.verdict === 'clear' ? '' : ', aunque la diferencia no es clara';
  return `Las noches de 80 o más, tu HRV da ${direction} que las de menos de 80 (${whole(good.mean)} contra ${whole(poor.mean)} ms)${sure}.`;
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
          <p className="lead">{hrvConclusion(t.hrv.byScore)}</p>
          <Scatter points={t.hrv.points} />
          <p className="mut3">Cada punto es una noche: cuanto más a la derecha, mejor dormiste; cuanto más arriba, más alta tu HRV a la mañana.</p>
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
