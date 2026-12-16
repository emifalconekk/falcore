// Progress → Metas: race and sleep goals with how they are going; reached race goals move to Cumplidas.
import type { ReactNode } from 'react';
import type { ProgressView, RaceGoalView, SleepGoalDetail } from '@panel/core';
import { clock, hoursMinutes, num, shortDate, whole } from '../lib/format';
import { SLEEP_GOALS } from '../lib/sleepGoals';
import { TrendLine } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { Kv, Section, Stats } from '../ui/SheetParts';
import { WeekDots } from '../ui/WeekDots';

type Open = (key: string) => void;

const chev = <Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} />;

function GoalCard({ label, open, sheet, children }: { label: string; open: Open; sheet: string; children: ReactNode }) {
  return (
    <button type="button" className="card tap" aria-haspopup="dialog" aria-label={`Meta ${label}`} onClick={() => open(sheet)} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
      {children}
    </button>
  );
}

/** Whether the trend gets to the goal by the race date. */
const PACE = {
  green: { color: '#30d158', text: 'llega a tiempo' },
  yellow: { color: '#ffd60a', text: 'llega justo' },
  red: { color: '#ff453a', text: 'con esta tendencia no llega' },
} as const;

function RaceCard({ g, open }: { g: RaceGoalView; open: Open }) {
  const gap = g.predictedSec !== null && g.targetSec !== null ? g.predictedSec - g.targetSec : null;
  return (
    <GoalCard label={g.label} open={open} sheet={`meta:${g.id}`}>
      <div className="kicker"><Icon name="flag" small />{g.label}{chev}</div>
      <div className="row" style={{ gap: 16, alignItems: 'baseline' }}>
        <div><div className="sv num">{g.predictedSec === null ? '—' : clock(g.predictedSec)}</div><div className="sl">hoy</div></div>
        <div><div className="sv num">{g.targetSec === null ? '—' : clock(g.targetSec)}</div><div className="sl">objetivo</div></div>
        {g.daysLeft !== null && <div><div className="sv num">{whole(g.daysLeft)} días</div><div className="sl">{shortDate(g.date!)}</div></div>}
      </div>
      {g.bar != null && g.pace != null && (
        <div className="minibar" role="img" aria-label={`${Math.round(g.bar * 100)} % de la mejora que pide la meta · ${PACE[g.pace].text}`}>
          <i style={{ width: `${g.bar * 100}%`, background: PACE[g.pace].color }} />
        </div>
      )}
      <div className="mut" style={{ marginTop: 6 }}>
        {gap !== null && gap > 0 ? `faltan ${clock(gap)}` : 'el VDOT de hoy ya alcanza'}
        {gap !== null && gap > 0 && (g.reachOn ? ` · llegarías el ${shortDate(g.reachOn)}` : ' · con la mejora de estas semanas no llega')}
      </div>
    </GoalCard>
  );
}

const sleepName = (g: SleepGoalDetail) => SLEEP_GOALS[g.kind].text(g.target);

function SleepCard({ g, open }: { g: SleepGoalDetail; open: Open }) {
  return (
    <GoalCard label={sleepName(g)} open={open} sheet={`metasueno:${g.kind}`}>
      <div className="kicker"><Icon name="moon" small />{sleepName(g)}{chev}</div>
      <div className="kv"><span>Esta semana</span><b className="num">{whole(g.progress.met)} de {whole(g.progress.nights)} noches</b></div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <WeekDots week={g.progress.week} />
        <span className="mut3">Racha {whole(g.progress.streak)}</span>
      </div>
    </GoalCard>
  );
}

export function GoalsTab({ p, open }: { p: ProgressView; open: Open }) {
  const active = p.races.filter((g) => g.achievedOn === null);
  const done = p.races.filter((g) => g.achievedOn !== null);
  return (
    <>
      {active.length > 0 && <div className="grphead"><span>Carrera</span></div>}
      {active.map((g) => <RaceCard key={g.id} g={g} open={open} />)}
      {p.sleepGoals.length > 0 && <div className="grphead"><span>Sueño</span></div>}
      {p.sleepGoals.map((g) => <SleepCard key={g.kind} g={g} open={open} />)}
      {active.length === 0 && p.sleepGoals.length === 0 && <div className="card mut">Sin metas. Se agregan en Ajustes → Metas.</div>}
      {done.length > 0 && (
        <section aria-label="Cumplidas">
          <div className="grphead"><span>Cumplidas</span><span>{done.length}</span></div>
          <div className="card list">
            {done.map((g) => (
              <div className="act" key={g.id}>
                <div className="aico road"><Icon name="flag" /></div>
                <div className="ab"><div className="an">{g.label}</div><div className="am">Lograda el {shortDate(g.achievedOn!)}</div></div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function RaceSheet({ g, p }: { g: RaceGoalView; p: ProgressView }) {
  const series = p.running.vdotSeries;
  return (
    <>
      <Stats items={[['VDOT hoy', g.vdotNow === null ? '—' : num(g.vdotNow, 1)], ['Pide VDOT', g.vdotNeeded === null ? '—' : num(g.vdotNeeded, 1)], ['Días', g.daysLeft === null ? '—' : whole(g.daysLeft)]]} />
      {series.length > 1 && (
        <Section title="VDOT hacia la meta">
          <TrendLine label="VDOT hacia la meta" values={series.map((s) => s.vdot)} labels={series.map((s) => shortDate(s.date))} baseline={g.vdotNeeded} color="#64d2ff" format={(v) => num(v, 1)} />
        </Section>
      )}
      <p className="mut">
        {g.vdotNeeded !== null && `Pide VDOT ${num(g.vdotNeeded, 1)}. `}
        {g.reachOn ? `Al ritmo de mejora de las últimas 8 semanas llegarías el ${shortDate(g.reachOn)}.` : 'Con la mejora de las últimas 8 semanas todavía no hay fecha de llegada.'}
      </p>
      <Section title="Intentos">
        {g.attempts.length === 0 ? <p className="mut3">Todavía no corriste esta distancia.</p> : [...g.attempts].reverse().map((a) => (
          <Kv key={a.date} label={shortDate(a.date)}>{clock(a.timeSec)}{g.targetSec !== null && a.timeSec <= g.targetSec ? ' · lograda' : ''}</Kv>
        ))}
      </Section>
    </>
  );
}

const TIME_KINDS = new Set(['bedtime', 'wake', 'regularity']);
/** Clock times plot as minutes after noon, so a night past midnight stays in order. */
const minutesAfterNoon = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return ((h + 12) % 24) * 60 + m;
};
const clockOf = (minutes: number) => {
  const total = (Math.round(minutes) + 12 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

function nightValue(g: SleepGoalDetail, value: string | number | null): string {
  if (value === null) return 'sin datos';
  if (g.kind === 'hours') return hoursMinutes(value as number);
  return String(value);
}

function SleepSheet({ g }: { g: SleepGoalDetail }) {
  const known = g.history.filter((n) => n.met !== null);
  const percent = known.length ? Math.round((known.filter((n) => n.met).length / known.length) * 100) : null;
  const time = TIME_KINDS.has(g.kind);
  const values = g.history.map((n) => (n.value === null ? null : time ? minutesAfterNoon(n.value as string) : (n.value as number)));
  const target = g.kind === 'regularity' ? null : time ? minutesAfterNoon(g.target as string) : (g.target as number);
  const missed = g.history.filter((n) => n.met === false).reverse();
  return (
    <>
      <Stats items={[['Cumplida', percent === null ? '—' : `${percent} %`], ['Noches', known.length], ['Racha', whole(g.progress.streak)]]} />
      {values.some((v) => v !== null) && (
        <Section title="Último mes">
          <TrendLine label={`${SLEEP_GOALS[g.kind].name} contra la meta`} values={values} labels={g.history.map((n) => shortDate(n.date))} baseline={target} color="#5e5ce6"
            format={(v) => (time ? clockOf(v) : g.kind === 'hours' ? hoursMinutes(v) : num(Math.round(v)))} />
        </Section>
      )}
      <section aria-label="Noches sin cumplir">
        <Section title="Noches sin cumplir">
          {missed.length === 0 ? <p className="mut3">Ninguna en el último mes.</p> : missed.map((n) => <Kv key={n.date} label={shortDate(n.date)}>{nightValue(g, n.value)}</Kv>)}
        </Section>
      </section>
    </>
  );
}

/** The sheet a goal key names (`meta:ID` or `metasueno:KIND`), with the chat topic it opens. */
export function goalSheet(key: string, p: ProgressView): { title: string; body: ReactNode; topic: string } | null {
  const [kind, id] = key.split(':');
  if (kind === 'meta') {
    const g = p.races.find((r) => String(r.id) === id);
    return g ? { title: g.label, body: <RaceSheet g={g} p={p} />, topic: 'race' } : null;
  }
  if (kind === 'metasueno') {
    const g = p.sleepGoals.find((s) => s.kind === id);
    return g ? { title: sleepName(g), body: <SleepSheet g={g} />, topic: 'sueno' } : null;
  }
  return null;
}
