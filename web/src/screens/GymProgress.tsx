// Progress → Gimnasio: the streak, sets per muscle group, routines and sessions, each opening its sheet.
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { frequencyWords, type GymExerciseSets, type GymView, type ProgressView, type VolumeChange } from '@panel/core';
import { num, shortDate } from '../lib/format';
import { Bars, TrendLine } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { Pending } from '../ui/Screen';
import { Kv, Section, Stats } from '../ui/SheetParts';

const GYM_COLOR = '#bf5af2';
const kg = (v: number) => `${num(v, v % 1 ? 1 : 0)} kg`;
const setsText = (sets: { w: number; r: number }[]) => sets.map((s) => `${num(s.w, s.w % 1 ? 1 : 0)} × ${s.r}`).join(' · ');
// The arrow and sign of a routine's volume change; flat within 2 %.
const changeText = (c: VolumeChange | null) => (c === null ? '—' : `${c.pct > 2 ? '↑' : c.pct < -2 ? '↓' : '→'} ${c.pct > 0 ? '+' : ''}${c.pct} %`);
const weekLabel = (w: string) => shortDate(w).split(' ')[0]!;

export const GROUPS_SHEET = 'grupos';

type Open = (key: string) => void;

function Row({ label, open, sheet, children }: { label: string; open: Open; sheet: string; children: ReactNode }) {
  return (
    <button type="button" className="act rowbtn" aria-haspopup="dialog" aria-label={label} onClick={() => open(sheet)}>
      {children}
      <Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} />
    </button>
  );
}

export function GymTab({ g, gym, error, retry, open }: { g: ProgressView['gym']; gym: GymView | null; error: string | null; retry: () => void; open: Open }) {
  const thisWeek = gym?.muscles.groups.filter((m) => m.sets.at(-1)! > 0) ?? [];
  return (
    <>
      <div className="card">
        <div className="kicker"><Icon name="gym" small />Racha · semanas con 4 de 5</div>
        <div className="big num">{g.streak}<small>semanas</small></div>
        <Bars values={g.perWeek.map((w) => w.sessions)} labels={g.perWeek.map((w) => weekLabel(w.weekStart))} tips={g.perWeek.map((w) => `sem. ${shortDate(w.weekStart)}`)} format={(v) => `${v} sesiones`} color={GYM_COLOR} />
      </div>
      {!gym ? <Pending error={error} onRetry={retry} /> : (
        <>
          <div className="card">
            <button type="button" className="card-open" aria-haspopup="dialog" aria-label="Series por grupo muscular" onClick={() => open(GROUPS_SHEET)}>
              <div className="kicker"><Icon name="chart" small />Series por grupo · esta semana<Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} /></div>
            </button>
            {thisWeek.length === 0 ? <div className="mut">Todavía no hay series esta semana.</div> : thisWeek.map((m) => <Kv key={m.group} label={m.group}>{m.sets.at(-1)} series</Kv>)}
          </div>
          {gym.routines.length > 0 && (
            <>
              <div className="grphead"><span>Rutinas</span><span>{gym.routines.length}</span></div>
              <div className="card list">
                {gym.routines.map((r) => (
                  <Row key={r.id} label={`Rutina ${r.name}`} open={open} sheet={`rutina:${r.id}`}>
                    <div className="aico gym"><Icon name="gym" /></div>
                    <div className="ab"><div className="an">{r.name}</div><div className="am">{r.exercises.length} ejercicios · {frequencyWords(r.perWeek)}</div></div>
                  </Row>
                ))}
              </div>
            </>
          )}
          <div className="grphead"><span>Últimas sesiones</span></div>
          <div className="card list">
            {gym.sessions.length === 0 && <div className="act mut">Sin sesiones de openGym todavía.</div>}
            {gym.sessions.map((s) => (
              <Row key={s.id} label={`Sesión ${s.name} del ${shortDate(s.date)}`} open={open} sheet={`sesion:${s.id}`}>
                <div className="aico gym"><Icon name="gym" /></div>
                <div className="ab"><div className="an">{s.name}{s.prs.length > 0 && <span className="tag t-green" style={{ marginLeft: 8 }}>Récord</span>}</div><div className="am">{shortDate(s.date)} · {s.exercises.reduce((n, e) => n + e.sets.length, 0)} series</div></div>
              </Row>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function ExerciseRows({ exercises, open }: { exercises: { id: string; name: string; detail?: ReactNode }[]; open: Open }) {
  return (
    <div className="list">
      {exercises.map((e) => (
        <Row key={e.id} label={e.name} open={open} sheet={`ejercicio:${e.id}`}>
          <div className="ab"><div className="an">{e.name}</div>{e.detail && <div className="am num">{e.detail}</div>}</div>
        </Row>
      ))}
    </div>
  );
}

const exerciseDetail = (e: GymExerciseSets) => <>{setsText(e.sets)}{e.pr && ' · récord'}</>;

type GymSheet = { title: string; body: ReactNode; topic: string | null };

/** The sheet a gym key names (`sesion:ID`, `rutina:ID`, `ejercicio:ID` or the groups), or null. */
export function gymSheet(key: string, gym: GymView, open: Open): GymSheet | null {
  const [kind, id] = key.split(':');
  if (key === GROUPS_SHEET) {
    return {
      title: 'Series por grupo muscular',
      topic: null,
      body: gym.muscles.groups.length === 0 ? <p className="mut">Todavía no hay series.</p> : gym.muscles.groups.map((m) => (
        <Section key={m.group} title={m.group}>
          <Bars label={`Series de ${m.group} por semana`} values={m.sets} labels={gym.muscles.weeks.map(weekLabel)} tips={gym.muscles.weeks.map((w) => `sem. ${shortDate(w)}`)} format={(v) => `${v} series`} color={GYM_COLOR} />
        </Section>
      )),
    };
  }
  if (kind === 'sesion') {
    const s = gym.sessions.find((x) => x.id === id);
    if (!s) return null;
    return {
      title: `${s.name} · ${shortDate(s.date)}`,
      topic: `gymSession:${s.date}`,
      body: (
        <>
          <Stats items={[['Duración', s.durationMin === null ? '—' : `${s.durationMin} min`], ['Volumen', `${num(Math.round(s.volume))} kg`], ['Series', s.exercises.reduce((n, e) => n + e.sets.length, 0)]]} />
          {s.prs.length > 0 && <div className="mut" style={{ marginTop: 8 }}>Récord en {s.prs.join(', ')}</div>}
          <Section title="Ejercicios"><ExerciseRows exercises={s.exercises.map((e) => ({ id: e.id, name: e.name, detail: exerciseDetail(e) }))} open={open} /></Section>
        </>
      ),
    };
  }
  if (kind === 'rutina') {
    const r = gym.routines.find((x) => x.id === id);
    if (!r) return null;
    return {
      title: r.name,
      topic: null,
      body: (
        <>
          <Stats items={[['Frecuencia', frequencyWords(r.perWeek)], ['Sesiones', r.sessions.length], ['Volumen', changeText(r.change)]]} />
          {r.change && <div className="mut" style={{ marginTop: 8 }}>De {num(Math.round(r.change.from))} kg en la primera sesión a {num(Math.round(r.change.to))} kg en la última.</div>}
          {r.policy && <div className="mut3" style={{ marginTop: 4 }}>Regla en openGym: {r.policy}</div>}
          {r.sessions.length > 1 && (
            <Section title="Volumen por sesión">
              <TrendLine label="Volumen por sesión" values={r.sessions.map((s) => s.volume)} labels={r.sessions.map((s) => shortDate(s.date))} color={GYM_COLOR} format={(v) => `${num(Math.round(v))} kg`} />
            </Section>
          )}
          <Section title="Ejercicios"><ExerciseRows exercises={r.exercises} open={open} /></Section>
        </>
      ),
    };
  }
  if (kind === 'ejercicio') {
    const e = gym.exercises.find((x) => x.id === id);
    if (!e) return null;
    const best = Math.max(0, ...e.history.map((h) => h.oneRm ?? 0));
    return {
      title: e.name,
      topic: `gymExercise:${e.id}`,
      body: (
        <>
          <div className="big num">{best ? num(best, best % 1 ? 1 : 0) : '—'}<small>kg 1RM est.</small></div>
          <Stats items={[['Grupo', e.group], ['Sesiones', e.history.length], ['Récords', e.prs.length]]} />
          {e.history.length > 1 && (
            <>
              <Section title="1RM estimado">
                <TrendLine label="1RM estimado" values={e.history.map((h) => h.oneRm)} labels={e.history.map((h) => shortDate(h.date))} color={GYM_COLOR} format={kg} />
              </Section>
              <Section title="Peso de trabajo">
                <TrendLine label="Peso de trabajo" values={e.history.map((h) => h.topW)} labels={e.history.map((h) => shortDate(h.date))} color="#0a84ff" format={kg} />
              </Section>
            </>
          )}
          {e.prs.length > 0 && <Section title="Récords">{[...e.prs].reverse().map((d) => <Kv key={d} label={shortDate(d)}>récord</Kv>)}</Section>}
          <Section title="Progresión en openGym">
            <Kv label="Regla">{e.policy ?? 'La que tenga la rutina'}</Kv>
            <p className="mut3">openGym sube el peso según esta regla. Si le preguntás al coach, puede dejarte una propuesta como nota en el ejercicio.</p>
          </Section>
        </>
      ),
    };
  }
  return null;
}

export function useGymChat() {
  const navigate = useNavigate();
  return (topic: string) => navigate(`/chat/nueva?pedido=${encodeURIComponent(topic)}`);
}
