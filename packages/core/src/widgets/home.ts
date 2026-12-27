// The home-screen widgets. Each one is drawn on a fixed frame, in points, that the phone scales to its own size.
import type { TodayView } from '../api';
import { mean } from '../stats';
import { clock, dayAndDate, hoursMinutes, KIND_LABEL, km, num, shortDate, weekdayName, weekdayShort } from '../format';
import type { RunStep } from '../plan';
import { bodyBatteryLevel, bodyBatteryReading, hrvStatus } from '../readings';
import { kgChange } from '../today-insights';
import type { IconName } from './icons';
import type { Pen } from './pen';
import {
  decimal, goalFacts, gymFacts, kindColor, lastNight, loadWord, NONE, phases, runFacts, show, slept, sleepWord, weekFacts, whole,
} from './facts';

export type WidgetSize = 'small' | 'medium' | 'large' | 'wide' | 'round' | 'line';
export type WidgetTheme = 'Corrida' | 'Sueño' | 'Recuperación' | 'Progreso' | 'Todo el día' | 'Pantalla de bloqueo';
export type Widget = { id: string; name: string; theme: WidgetTheme; size: WidgetSize; description: string; draw: (p: Pen, view: TodayView) => void };

const LEFT = 15;
const right = (p: Pen) => p.w - LEFT;
const inner = (p: Pen) => p.w - 2 * LEFT;

// Pieces that several widgets share.

function dial(p: Pen, share: number | null, color: string, value: string, caption: string, below?: string, belowColor?: string, cx = p.w / 2, cy = 90) {
  p.gauge(cx, cy, 41, 9, share, color);
  p.text(value, cx, cy - 20, { size: value.length > 4 ? 23 : 28, bold: true, align: 'center', w: 62 });
  p.text(caption, cx, cy + 12, { size: 11.5, bold: true, color: p.c.soft, align: 'center', w: 60 });
  if (below) p.text(below, cx, cy + 43, { size: 12, bold: true, color: belowColor ?? p.c.soft, align: 'center', w: inner(p) });
}

/** A big number with a word beside it. */
function headline(p: Pen, value: string, beside: string, color: string, y = 37) {
  const end = p.text(value, LEFT, y, { size: 28, bold: true, w: inner(p) * 0.62 }).right;
  p.text(beside, end + 7, y + 13, { size: 13, bold: true, color, w: right(p) - end - 7 });
}

function runHeader(p: Pen, view: TodayView) {
  const run = runFacts(view);
  if (run) p.header('run', run.day, run.label, run.done ? p.c.green : kindColor(run.kind, p.c));
  else p.header('run', 'HOY');
  return run;
}

function runWhen(p: Pen, run: NonNullable<ReturnType<typeof runFacts>>) {
  p.footer(run.when, { icon: run.done ? 'heart' : 'sun' });
}

function weekStrip(p: Pen, view: TodayView, y: number) {
  const slot = inner(p) / 7;
  view.week.forEach((day, i) => {
    const cx = LEFT + slot * (i + 0.5);
    const isToday = day.date === view.date;
    p.text(weekdayShort(day.date), cx, y, { size: 12, bold: true, color: isToday ? p.c.accent : p.c.soft, align: 'center', w: slot });
    const color = day.kind ? kindColor(day.kind, p.c) : p.c.green;
    const ran = day.status === 'done' || day.km > 0;
    p.dot(cx, y + 32, 13, ran ? color : day.status === 'planned' ? `${color}4d` : p.c.track);
    if (ran) p.icon('check', cx - 9, y + 23, 18, p.c.ink);
    else if (day.status === 'planned') p.dot(cx, y + 32, 4.5, color);
    if (day.km > 0) p.text(num(day.km, day.km % 1 ? 1 : 0), cx, y + 50, { size: 11.5, bold: true, align: 'center', w: slot });
  });
}

const recoveryRows = (p: Pen, view: TodayView) => {
  const w = view.widgets;
  const hrvStatusNow = w.hrv !== null && w.hrvRange ? hrvStatus(w.hrv, w.hrvRange) : null;
  const hrvWords = { low: 'Bajo tu rango', balanced: 'En tu rango', high: 'Sobre tu rango' } as const;
  return {
    hrvWord: hrvStatusNow ? hrvWords[hrvStatusNow] : '',
    hrvColor: hrvStatusNow === 'low' ? p.c.orange : p.c.cyan,
    battery: w.bodyBattery === null ? '' : bodyBatteryReading(bodyBatteryLevel(w.bodyBattery))[0],
    baseline: show(w.restingHrBaseline, (v) => `Prom. ${Math.round(v)}`),
  };
};

/** Sleep, HRV, resting HR and Body Battery, two by two. */
function recoveryGrid(p: Pen, view: TodayView, y: number) {
  const w = view.widgets;
  const words = recoveryRows(p, view);
  const cells: [string, string, string, string][] = [
    ['Sueño', whole(w.sleepScore), w.sleepHours === null ? '' : hoursMinutes(w.sleepHours), p.c.green],
    ['HRV', w.hrv === null ? NONE : `${whole(w.hrv)} ms`, words.hrvWord, words.hrvColor],
    ['FC en reposo', w.restingHr === null ? NONE : `${whole(w.restingHr)} ppm`, words.baseline === NONE ? '' : words.baseline, p.c.soft],
    ['Body Battery', whole(w.bodyBattery), words.battery, p.c.cyan],
  ];
  const half = inner(p) / 2;
  cells.forEach(([name, value, note, color], i) => {
    const x = LEFT + (i % 2) * half;
    const top = y + Math.floor(i / 2) * 51;
    p.text(name, x, top, { size: 12, color: p.c.soft, w: half - 10 });
    const end = p.text(value, x, top + 16, { size: 20, bold: true, w: half * 0.55 }).right;
    if (note) p.text(note, end + 6, top + 22, { size: 12, bold: true, color, w: x + half - 8 - end - 6 });
  });
}

function phaseMix(p: Pen, view: TodayView, y: number) {
  const list = phases(lastNight(view), p.c);
  const total = list.reduce((sum, s) => sum + (s.hours ?? 0), 0);
  if (!total) return p.rect(LEFT, y, inner(p), 12, 6, p.c.track);
  const width = inner(p) - 3 * (list.length - 1);
  let x = LEFT;
  for (const phase of list) {
    const w = ((phase.hours ?? 0) / total) * width;
    p.rect(x, y, w, 12, 4, phase.color);
    x += w + 3;
  }
}

function phaseGrid(p: Pen, view: TodayView, y: number) {
  const half = inner(p) / 2;
  phases(lastNight(view), p.c).forEach((phase, i) =>
    p.row(phase.name, phase.text, LEFT + (i % 2) * (half + 7), y + Math.floor(i / 2) * 24, half - 7, { dot: phase.color }));
}

const ringsOf = (p: Pen, view: TodayView) => {
  const w = view.widgets;
  return [
    { name: 'Sueño', text: whole(w.sleepScore), share: w.sleepScore === null ? null : w.sleepScore / 100, color: p.c.green },
    { name: 'Body Battery', text: whole(w.bodyBattery), share: w.bodyBattery === null ? null : w.bodyBattery / 100, color: p.c.cyan },
    { name: 'Pasos', text: whole(w.steps), share: w.steps === null ? null : w.steps / STEPS_GOAL, color: p.c.orange },
  ];
};
export const STEPS_GOAL = 10_000;

const lastDays = (view: TodayView, n: number) => view.history.slice(-n);
const dayLetters = (days: { date: string }[]) => days.map((d) => weekdayShort(d.date));

function gymState(p: Pen, view: TodayView, x: number, y: number, w: number) {
  const gym = gymFacts(view);
  p.text(gym?.state ?? '', x, y, { size: 13, color: gym?.done ? p.c.green : p.c.soft, w });
}

/** A repeat counts once per lap; distances become minutes at an easy pace, only to size the block. */
function blocks(steps: RunStep[]): { minutes: number; hard: boolean; rest: boolean }[] {
  return steps.flatMap((s) => (s.kind === 'repeat'
    ? Array.from({ length: s.times }, () => blocks(s.steps)).flat()
    : [{ minutes: s.minutes ?? (s.km ?? 1) * 6, hard: s.pace !== undefined, rest: s.kind === 'recover' }]));
}

function stepsText(steps: RunStep[]): string {
  const main = steps.find((s) => s.kind === 'repeat') ?? steps.at(-1);
  if (!main) return '';
  const one = main.kind === 'repeat' ? main.steps.filter((s) => s.kind !== 'repeat') : [main];
  const amount = (s: Exclude<RunStep, { kind: 'repeat' }>) => (s.km !== undefined ? km(s.km) : s.minutes !== undefined ? `${num(s.minutes, s.minutes % 1 ? 1 : 0)} min` : '');
  return one.map((s) => [amount(s), s.kind === 'recover' ? 'suave' : s.pace ? `a ${s.pace[0]}–${s.pace[1]}` : s.hr ? `FC ${s.hr[0]}–${s.hr[1]}` : ''].filter(Boolean).join(' ')).join(' · ');
}

const NO_RUN = 'Hoy no hay corrida';

const running: Widget[] = [
  { id: 'corrida-chico', name: 'Corrida', theme: 'Corrida', size: 'small', description: 'La sesión de hoy o la de mañana, con el mejor horario.',
    draw(p, view) {
      const run = runHeader(p, view);
      p.text(run?.title ?? NO_RUN, LEFT, 48, { size: 20, bold: true, lines: 3 });
      if (run) runWhen(p, run);
    } },
  { id: 'corrida-mediano', name: 'Corrida, mediano', theme: 'Corrida', size: 'medium', description: 'Lo mismo, con lugar para leer la sesión de una.',
    draw(p, view) {
      const run = runHeader(p, view);
      p.text(run?.title ?? NO_RUN, LEFT, 52, { size: 25, bold: true, lines: 2 });
      if (run) runWhen(p, run);
    } },
  { id: 'sesion-paso-a-paso', name: 'Sesión paso a paso', theme: 'Corrida', size: 'medium', description: 'La forma del entrenamiento: el trote y cada repetición.',
    draw(p, view) {
      const run = runHeader(p, view);
      if (!run) return void p.text(NO_RUN, LEFT, 52, { size: 25, bold: true });
      p.text(run.title, LEFT, 40, { size: 17, bold: true });
      const list = blocks(run.steps);
      const total = list.reduce((sum, b) => sum + b.minutes, 0);
      const gap = list.length > 20 ? 1 : 3;
      let x = LEFT;
      for (const block of list) {
        const w = (block.minutes / total) * (inner(p) - gap * (list.length - 1));
        const h = block.hard ? 40 : block.rest ? 10 : 18;
        p.rect(x, 112 - h, w, h, 4, block.hard ? p.c.orange : block.rest ? p.c.track : p.c.green);
        x += w + gap;
      }
      p.footer(stepsText(run.steps), { color: p.c.text, bold: true });
    } },
  { id: 'mejor-horario', name: 'Mejor horario', theme: 'Corrida', size: 'small', description: 'A qué hora conviene salir y con qué clima.',
    draw(p, view) {
      const best = view.bestHour;
      p.header('sun', 'PARA CORRER');
      p.text(best?.time ?? NONE, LEFT, 48, { size: 38, bold: true });
      p.text(best ? `${best.tomorrow ? 'Mañana · ' : ''}${Math.round(best.tempC)} °C` : view.run ? 'Sin pronóstico' : NO_RUN, LEFT, 95, { size: 15, bold: true, color: p.c.cyan });
      if (view.upcoming?.day === 'today' && view.upcoming.alerts.includes('heat')) p.footer('Calor todo el día', { color: p.c.orange, bold: true });
    } },
  { id: 'ultima-corrida-chico', name: 'Última corrida', theme: 'Corrida', size: 'small', description: 'Distancia, ritmo y pulso de la última.',
    draw(p, view) {
      const run = view.lastRun;
      p.header('run', run ? `ÚLTIMA · ${weekdayName(run.date).slice(0, 3).toUpperCase()}` : 'ÚLTIMA');
      p.text(run ? km(Math.round(run.km * 10) / 10) : NONE, LEFT, 48, { size: 34, bold: true });
      p.text(run?.paceSecPerKm ? `${clock(run.paceSecPerKm)} por km` : run ? 'Sin ritmo' : 'Todavía sin datos', LEFT, 93, { size: 15, bold: true, color: p.c.green });
      if (run?.avgHr) p.footer(`${Math.round(run.avgHr)} ppm`, { icon: 'heart' });
    } },
  { id: 'ultima-corrida-mediano', name: 'Última corrida, mediano', theme: 'Corrida', size: 'medium', description: 'Con el tiempo de esa salida.',
    draw(p, view) {
      const run = view.lastRun;
      p.header('run', 'ÚLTIMA CORRIDA', run ? dayAndDate(run.date) : undefined);
      p.text(run?.name ?? 'Todavía sin datos', LEFT, 46, { size: 22, bold: true });
      if (run) p.stats([[num(run.km, 1), 'km'], [clock(run.durationSec), 'tiempo'], [show(run.paceSecPerKm, clock), 'por km'], [whole(run.avgHr), 'ppm']], LEFT, 96, inner(p));
    } },
  { id: 'semana', name: 'Semana', theme: 'Corrida', size: 'medium', description: 'Los siete días: lo corrido y lo que falta.',
    draw(p, view) {
      p.header('cal', 'SEMANA', weekFacts(view).text);
      weekStrip(p, view, 59);
    } },
  { id: 'corridas-semana', name: 'Corridas de la semana', theme: 'Corrida', size: 'small', description: 'Cuántas hiciste de las que tocan.',
    draw(p, view) {
      const week = weekFacts(view);
      p.header('run', 'SEMANA');
      dial(p, week.share, p.c.green, `${week.done}/${week.planned}`, 'corridas', week.km);
    } },
  { id: 'semana-chico', name: 'Próximas corridas', theme: 'Corrida', size: 'small', description: 'Lo que falta de la semana, en lista.',
    draw(p, view) {
      p.header('cal', 'LO QUE FALTA');
      const left = view.week.filter((d) => d.status === 'planned' && d.date >= view.date).slice(0, 4);
      if (!left.length) p.text('Nada más esta semana', LEFT, 52, { size: 17, bold: true, lines: 3 });
      left.forEach((day, i) => p.row(day.date === view.date ? 'Hoy' : weekdayName(day.date), day.kind ? KIND_LABEL[day.kind] : '', LEFT, 48 + i * 25, inner(p), { dot: day.kind ? kindColor(day.kind, p.c) : p.c.green }));
    } },
];

const sleeping: Widget[] = [
  { id: 'sueno', name: 'Sueño', theme: 'Sueño', size: 'small', description: 'El puntaje y las horas de anoche.',
    draw(p, view) {
      const { sleepScore, sleepHours } = view.widgets;
      p.header('moon', 'SUEÑO');
      dial(p, sleepScore === null ? null : sleepScore / 100, p.c.green, whole(sleepScore), sleepWord(sleepScore), show(sleepHours, hoursMinutes));
    } },
  { id: 'sueno-numero', name: 'Horas de sueño', theme: 'Sueño', size: 'small', description: 'Las horas bien grandes y cuándo dormiste.',
    draw(p, view) {
      p.header('moon', 'ANOCHE');
      p.text(show(view.widgets.sleepHours, hoursMinutes), LEFT, 48, { size: 34, bold: true });
      p.text(`Puntaje ${whole(view.widgets.sleepScore)}`, LEFT, 93, { size: 15, bold: true, color: p.c.green });
      p.footer(slept(lastNight(view)) ?? '');
    } },
  { id: 'sueno-fases-chico', name: 'Fases del sueño', theme: 'Sueño', size: 'small', description: 'Profundo, REM y ligero de anoche.',
    draw(p, view) {
      p.header('moon', 'FASES');
      phaseMix(p, view, 46);
      phases(lastNight(view), p.c).slice(0, 3).forEach((phase, i) => p.row(phase.name, phase.text, LEFT, 71 + i * 23, inner(p), { size: 12.5, dot: phase.color }));
    } },
  { id: 'sueno-fases-mediano', name: 'Fases del sueño, mediano', theme: 'Sueño', size: 'medium', description: 'Con el tiempo despierto y el puntaje.',
    draw(p, view) {
      p.header('moon', `ANOCHE · ${show(view.widgets.sleepHours, hoursMinutes)}`, `Puntaje ${whole(view.widgets.sleepScore)}`);
      phaseMix(p, view, 54);
      phaseGrid(p, view, 88);
    } },
  { id: 'sueno-semana-chico', name: 'Sueño, 7 noches', theme: 'Sueño', size: 'small', description: 'El puntaje de cada noche.',
    draw(p, view) {
      const week = lastDays(view, 7);
      p.header('moon', '7 NOCHES');
      headline(p, whole(view.widgets.sleepScore), `prom. ${whole(mean(week.map((d) => d.sleepScore)))}`, p.c.text);
      p.bars(week.map((d) => d.sleepScore), LEFT, 80, inner(p), 44, p.c.green, dayLetters(week));
    } },
  { id: 'sueno-semana-mediano', name: 'Sueño, 7 noches, mediano', theme: 'Sueño', size: 'medium', description: 'Con el número de cada noche a la vista.',
    draw(p, view) {
      const week = lastDays(view, 7);
      p.header('moon', '7 NOCHES', `Promedio ${whole(mean(week.map((d) => d.sleepScore)))}`);
      const slot = inner(p) / 7;
      week.forEach((d, i) => p.text(whole(d.sleepScore), LEFT + slot * (i + 0.5), 42, { size: 14, bold: true, align: 'center', w: slot }));
      p.bars(week.map((d) => d.sleepScore), LEFT, 63, inner(p), 60, p.c.green, dayLetters(week));
    } },
];

const trendWidgets = (metric: { id: string; icon: IconName; title: string; name: string; describe: [string, string] }, draw: (p: Pen, view: TodayView, wide: boolean) => string | undefined): Widget[] =>
  ([['chico', 'small', metric.name, metric.describe[0]], ['mediano', 'medium', `${metric.name}, mediano`, metric.describe[1]]] as const).map(([suffix, size, name, description]) => ({
    id: `${metric.id}-${suffix}`, name, theme: 'Recuperación', size, description,
    draw(p, view) { p.header(metric.icon, metric.title, draw(p, view, size === 'medium')); },
  }));

const recovering: Widget[] = [
  { id: 'recuperacion', name: 'Recuperación', theme: 'Recuperación', size: 'medium', description: 'Sueño, HRV, FC en reposo y Body Battery juntos.',
    draw(p, view) { p.header('heart', 'RECUPERACIÓN'); recoveryGrid(p, view, 45); } },
  { id: 'recuperacion-chico', name: 'Recuperación, chico', theme: 'Recuperación', size: 'small', description: 'Los cuatro números, sin gráficos.',
    draw(p, view) {
      const w = view.widgets;
      p.header('heart', 'RECUPERACIÓN');
      const rows: [string, string, string?][] = [['Sueño', whole(w.sleepScore)], ['HRV', w.hrv === null ? NONE : `${whole(w.hrv)} ms`, recoveryRows(p, view).hrvColor], ['FC', w.restingHr === null ? NONE : `${whole(w.restingHr)} ppm`], ['Batería', whole(w.bodyBattery)]];
      rows.forEach(([name, value, color], i) => p.row(name, value, LEFT, 45 + i * 25, inner(p), { size: 14, ...(color && { color }) }));
    } },
  { id: 'recuperacion-anillos', name: 'Anillos', theme: 'Recuperación', size: 'small', description: 'Sueño, Body Battery y pasos en tres anillos.',
    draw(p, view) { p.rings(p.w / 2, p.h / 2, 63, ringsOf(p, view)); } },
  { id: 'recuperacion-anillos-mediano', name: 'Anillos, mediano', theme: 'Recuperación', size: 'medium', description: 'Los tres anillos con sus números al lado.',
    draw(p, view) {
      const list = ringsOf(p, view);
      p.rings(LEFT + 63, p.h / 2, 63, list);
      list.forEach((ring, i) => p.row(ring.name, ring.text, 164, 41 + i * 30, right(p) - 164, { size: 15, dot: ring.color }));
    } },
  { id: 'body-battery', name: 'Body Battery', theme: 'Recuperación', size: 'small', description: 'La energía con la que arrancaste el día.',
    draw(p, view) {
      const value = view.widgets.bodyBattery;
      p.header('bolt', 'BODY BATTERY');
      dial(p, value === null ? null : value / 100, p.c.cyan, whole(value), recoveryRows(p, view).battery || NONE);
    } },
  { id: 'body-battery-semana', name: 'Body Battery, 7 días', theme: 'Recuperación', size: 'medium', description: 'Hasta dónde cargó y bajó cada día.',
    draw(p, view) {
      const week = lastDays(view, 7);
      p.header('bolt', 'BODY BATTERY', `Hoy ${whole(view.widgets.bodyBattery)}`);
      if (!week.length) return p.empty(LEFT, 44, inner(p), 80);
      const slot = inner(p) / week.length;
      const [top, height] = [44, 78];
      week.forEach((d, i) => {
        const cx = LEFT + slot * (i + 0.5);
        p.text(weekdayShort(d.date), cx, 128, { size: 10.5, bold: true, color: p.c.soft, align: 'center', w: slot });
        if (d.batteryHigh === null || d.batteryLow === null) return;
        const bar = Math.max(8, ((d.batteryHigh - d.batteryLow) / 100) * height);
        p.rect(cx - 8, Math.min(top + height - bar, top + height * (1 - d.batteryHigh / 100)), 16, bar, 8, i === week.length - 1 ? p.c.cyan : `${p.c.cyan}80`);
      });
    } },
  ...trendWidgets({ id: 'hrv', icon: 'pulse', title: 'HRV', name: 'HRV', describe: ['Tus últimas noches contra tu rango normal.', 'Con el rango escrito y el gráfico más ancho.'] }, (p, view, wide) => {
    const { hrv, hrvRange } = view.widgets;
    const words = recoveryRows(p, view);
    headline(p, whole(hrv), words.hrvWord || 'ms', words.hrvColor);
    p.spark(view.history.map((d) => d.hrv), LEFT, 80, inner(p), 62, p.c.cyan, hrvRange);
    return wide && hrvRange ? `Tu rango: ${hrvRange[0]}–${hrvRange[1]}` : undefined;
  }),
  ...trendWidgets({ id: 'fc-reposo', icon: 'heart', title: 'FC EN REPOSO', name: 'FC en reposo', describe: ['Tu pulso en reposo y cómo viene.', 'Dos semanas en un gráfico ancho.'] }, (p, view, wide) => {
    const { restingHr, restingHrBaseline } = view.widgets;
    headline(p, whole(restingHr), wide ? `ppm · tu promedio es ${whole(restingHrBaseline)}` : `prom. ${whole(restingHrBaseline)}`, p.c.text);
    p.spark(view.history.map((d) => d.restingHr), LEFT, 80, inner(p), 62, p.c.red);
    return wide ? '14 días' : undefined;
  }),
  { id: 'tendencias', name: 'Tendencias', theme: 'Recuperación', size: 'large', description: 'HRV, pulso, sueño y pasos, cada uno con su línea.',
    draw(p, view) {
      const w = view.widgets;
      p.header('pulse', 'TENDENCIAS', '14 días');
      const rows: [string, string, string, (number | null)[], string][] = [
        ['HRV', whole(w.hrv), 'ms', view.history.map((d) => d.hrv), p.c.cyan], ['FC en reposo', whole(w.restingHr), 'ppm', view.history.map((d) => d.restingHr), p.c.red],
        ['Sueño', whole(w.sleepScore), '', view.history.map((d) => d.sleepScore), p.c.green], ['Pasos', whole(w.steps), '', view.history.map((d) => d.steps), p.c.orange],
      ];
      rows.forEach(([name, value, unit, series, color], i) => {
        const y = 45 + i * 75;
        p.text(name, LEFT, y + 9, { size: 12.5, color: p.c.soft, w: 92 });
        const end = p.text(value, LEFT, y + 26, { size: 22, bold: true, w: unit ? 56 : 92 }).right;
        if (unit) p.text(unit, end + 4, y + 35, { size: 12, color: p.c.soft, w: 30 });
        p.spark(series, 118, y, right(p) - 118, 62, color);
      });
    } },
];

const progressing: Widget[] = [
  { id: 'vdot', name: 'VDOT', theme: 'Progreso', size: 'small', description: 'Tu nivel de hoy contra el que pide la meta.',
    draw(p, view) {
      const goal = goalFacts(view);
      p.header('target', 'VDOT');
      dial(p, goal.share, p.c.blue, decimal(goal.now), 'hoy', goal.needed ? `Meta ${decimal(goal.needed)}` : undefined, p.c.yellow);
    } },
  { id: 'vdot-mediano', name: 'VDOT, mediano', theme: 'Progreso', size: 'medium', description: 'Cuánto te falta para el nivel que pide la meta.',
    draw(p, view) {
      const goal = goalFacts(view);
      p.header('target', 'VDOT', goal.label ? `Meta: ${goal.label}` : undefined);
      p.text(decimal(goal.now), LEFT, 50, { size: 38, bold: true, w: 130 });
      if (goal.gap) p.text(goal.gap, right(p), 70, { size: 15, bold: true, color: p.c.yellow, align: 'right', w: 160 });
      p.progress(LEFT, 112, inner(p), 12, goal.share, p.c.blue);
    } },
  { id: 'cuenta-regresiva', name: 'Cuenta regresiva', theme: 'Progreso', size: 'small', description: 'Los días que faltan para tu próxima carrera.',
    draw(p, view) {
      const { days, label, date } = goalFacts(view);
      p.header('flag', 'CARRERA');
      p.text(show(days, (d) => (d === 0 ? 'Hoy' : num(d))), LEFT, 38, { size: 50, bold: true });
      p.text(days === null ? 'Sin carrera con fecha' : days === 0 ? 'es la carrera' : days === 1 ? 'día' : 'días', LEFT, 99, { size: 15, bold: true });
      if (label && date) p.footer(`${label} · ${shortDate(date)}`, { color: p.c.yellow, bold: true });
    } },
  { id: 'carrera-mediano', name: 'Próxima carrera', theme: 'Progreso', size: 'medium', description: 'Los días que faltan, la meta y tu nivel de hoy.',
    draw(p, view) {
      const goal = goalFacts(view);
      p.header('flag', 'PRÓXIMA CARRERA', goal.date ? shortDate(goal.date) : undefined);
      p.text(show(goal.days, (d) => (d === 0 ? 'Hoy' : num(d))), LEFT, 48, { size: 54, bold: true, w: 122 });
      p.text(goal.days === null ? 'sin fecha' : goal.days === 1 ? 'día' : goal.days ? 'días' : '', LEFT, 114, { size: 14, color: p.c.soft, w: 122 });
      const rows: [string, string, string?][] = [['Meta', goal.label ?? NONE], ['VDOT hoy', decimal(goal.now)], ['Necesitás', decimal(goal.needed), p.c.yellow]];
      rows.forEach(([name, value, color], i) => p.row(name, value, 154, 52 + i * 28, right(p) - 154, { size: 14, ...(color && { color }) }));
    } },
  { id: 'carga', name: 'Carga', theme: 'Progreso', size: 'small', description: 'Si estás cargando de más o de menos.',
    draw(p, view) {
      const ratio = view.widgets.loadRatio;
      p.header('bolt', 'CARGA');
      dial(p, ratio === null ? null : ratio / 2, ratio !== null && ratio > 1.3 ? p.c.orange : p.c.green, decimal(ratio), loadWord(ratio), 'Zona 0,8 a 1,3');
    } },
  { id: 'peso', name: 'Peso', theme: 'Progreso', size: 'small', description: 'Tu último pesaje y cómo viene.',
    draw(p, view) {
      const latest = view.weight.at(-1);
      const change = kgChange(view.weight, 28);
      p.header('scale', 'PESO');
      headline(p, show(latest?.kg, (kg) => num(kg, 1)), change === null ? 'kg' : `kg · ${change > 0 ? '+' : ''}${num(change, 1)}`, p.c.text);
      p.spark(view.weight.map((w) => w.kg), LEFT, 80, inner(p), 62, p.c.purple);
    } },
];

const wholeDay: Widget[] = [
  { id: 'resumen', name: 'Resumen del día', theme: 'Todo el día', size: 'large', description: 'Corrida, gimnasio, recuperación y semana en uno solo.',
    draw(p, view) {
      const run = runHeader(p, view);
      p.text(run?.title ?? NO_RUN, LEFT, 42, { size: 21, bold: true });
      if (run) { p.icon('sun', LEFT, 71, 16); p.text(run.when, LEFT + 22, 71, { size: 13.5, color: p.c.soft }); }
      p.divider(97);
      p.icon('gym', LEFT, 107, 17);
      p.row('Gimnasio', gymFacts(view)?.name ?? 'Hoy no toca', LEFT + 25, 107, inner(p) - 25, { size: 14 });
      p.divider(134);
      recoveryGrid(p, view, 145);
      p.divider(249);
      weekStrip(p, view, 267);
    } },
  { id: 'resumen-mediano', name: 'Resumen, mediano', theme: 'Todo el día', size: 'medium', description: 'Qué toca y cómo amaneciste, sin ocupar tanto.',
    draw(p, view) {
      const w = view.widgets;
      const run = runHeader(p, view);
      p.text(run?.title ?? NO_RUN, LEFT, 41, { size: 20, bold: true });
      if (run) p.text(run.when, LEFT, 69, { size: 13.5, color: p.c.soft });
      p.stats([[whole(w.sleepScore), 'sueño'], [whole(w.hrv), 'HRV'], [whole(w.restingHr), 'ppm'], [whole(w.bodyBattery), 'batería']], LEFT, 101, inner(p));
    } },
  { id: 'manana', name: 'Buen día', theme: 'Todo el día', size: 'large', description: 'Para mirar al despertarte: la noche y lo que viene.',
    draw(p, view) {
      const w = view.widgets;
      const run = runFacts(view);
      p.header('sun', 'BUEN DÍA', dayAndDate(view.date));
      dial(p, w.sleepScore === null ? null : w.sleepScore / 100, p.c.green, whole(w.sleepScore), 'sueño', undefined, undefined, LEFT + 50, 94);
      p.text(show(w.sleepHours, hoursMinutes), 138, 70, { size: 28, bold: true });
      p.text(slept(lastNight(view)) ?? '', 138, 105, { size: 14, color: p.c.soft });
      phaseMix(p, view, 154);
      phaseGrid(p, view, 180);
      p.divider(236);
      p.stats([[whole(w.hrv), 'HRV'], [whole(w.restingHr), 'ppm'], [whole(w.bodyBattery), 'batería'], [decimal(w.loadRatio), 'carga']], LEFT, 248, inner(p));
      p.divider(300);
      p.icon('run', LEFT, 314, 18);
      p.row(run ? `${run.label} · ${run.when}` : NO_RUN, gymFacts(view)?.name ?? '', LEFT + 26, 315, inner(p) - 26, { size: 14 });
    } },
  { id: 'hoy-toca', name: 'Hoy toca', theme: 'Todo el día', size: 'small', description: 'Corrida y gimnasio en un cuadradito.',
    draw(p, view) {
      const run = runFacts(view);
      p.header('cal', 'HOY TOCA');
      p.icon('run', LEFT, 45, 18, p.c.orange);
      p.text(run ? run.label : 'Sin corrida', LEFT + 25, 44, { size: 17, bold: true, color: p.c.orange });
      p.text(run?.when ?? '', LEFT, 68, { size: 13, color: p.c.soft });
      p.icon('gym', LEFT, 96, 18, p.c.purple);
      p.text(gymFacts(view)?.name ?? 'Sin gimnasio', LEFT + 25, 95, { size: 17, bold: true, color: p.c.purple });
      gymState(p, view, LEFT, 119, inner(p));
    } },
  { id: 'gimnasio-mediano', name: 'Gimnasio y corrida', theme: 'Todo el día', size: 'medium', description: 'Las dos cosas que tocan hoy, una al lado de la otra.',
    draw(p, view) {
      const run = runFacts(view);
      const half = inner(p) / 2;
      const second = LEFT + half + 8;
      p.header('cal', 'HOY TOCA');
      p.icon('run', LEFT, 46, 24, p.c.orange);
      p.text(run?.title ?? NO_RUN, LEFT, 78, { size: 17, bold: true, w: half - 8, lines: 2 });
      p.text(run?.when ?? '', LEFT, 124, { size: 13, color: p.c.soft, w: half - 8 });
      p.icon('gym', second, 46, 24, p.c.purple);
      p.text(gymFacts(view)?.name ?? 'Sin gimnasio', second, 78, { size: 17, bold: true, w: half - 8, lines: 2 });
      gymState(p, view, second, 124, half - 8);
    } },
  { id: 'gimnasio', name: 'Gimnasio', theme: 'Todo el día', size: 'small', description: 'La rutina de hoy y si ya la hiciste.',
    draw(p, view) {
      const gym = gymFacts(view);
      p.header('gym', 'GIMNASIO');
      p.text(gym?.name ?? 'Hoy no toca', LEFT, 54, { size: 26, bold: true, lines: 2 });
      if (gym) p.footer(gym.state, { icon: gym.done ? 'check' : 'ring', color: gym.done ? p.c.green : p.c.purple, bold: true });
    } },
  { id: 'pasos-chico', name: 'Pasos', theme: 'Todo el día', size: 'small', description: 'Los de hoy contra tu semana.',
    draw(p, view) {
      const week = lastDays(view, 7);
      p.header('shoe', 'PASOS');
      p.text(whole(view.widgets.steps), LEFT, 37, { size: 28, bold: true });
      p.bars(week.map((d) => d.steps), LEFT, 80, inner(p), 44, p.c.orange, dayLetters(week));
    } },
  { id: 'pasos-mediano', name: 'Pasos, mediano', theme: 'Todo el día', size: 'medium', description: 'Los siete días en barras anchas.',
    draw(p, view) {
      const week = lastDays(view, 7);
      p.header('shoe', 'PASOS', `Promedio ${whole(mean(week.map((d) => d.steps)))}`);
      p.text(whole(view.widgets.steps), LEFT, 37, { size: 28, bold: true });
      p.bars(week.map((d) => d.steps), LEFT, 80, inner(p), 44, p.c.orange, dayLetters(week));
    } },
  { id: 'calorias', name: 'Calorías', theme: 'Todo el día', size: 'small', description: 'Lo que quemaste hoy.',
    draw(p, view) {
      const biggest = view.caloriesByActivity?.[0];
      p.header('flame', 'CALORÍAS');
      p.text(whole(view.calories.burned), LEFT, 48, { size: 36, bold: true });
      p.text('quemadas hoy', LEFT, 95, { size: 15, bold: true, color: p.c.orange });
      if (biggest) p.footer(`${whole(biggest.kcal)} en ${biggest.name}`);
    } },
];

export const HOME_WIDGETS: readonly Widget[] = [...running, ...sleeping, ...recovering, ...progressing, ...wholeDay];
