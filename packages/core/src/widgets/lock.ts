// The lock-screen widgets. iOS paints them in one color over the photo, so they rely on size and shape.
import type { TodayView } from '../api';
import { clock, hoursMinutes, km, num, shortDate, weekdayName, weekdayShort } from '../format';
import { decimal, goalFacts, gymFacts, lastNight, NONE, runFacts, show, slept, weekFacts, whole } from './facts';
import { STEPS_GOAL, type Widget } from './home';
import type { IconName } from './icons';
import type { Pen } from './pen';

const theme = 'Pantalla de bloqueo';
const CENTER = 36;

/** A round dial: an icon on top or a caption below, and the value in the middle. */
function dial(p: Pen, value: string, { share, icon, caption }: { share?: number | null; icon?: IconName; caption?: string }) {
  if (share !== undefined) p.gauge(CENTER, CENTER, 32, 5.5, share, p.c.text);
  if (icon) p.icon(icon, CENTER - 8, 12, 16, p.c.text);
  p.text(value, CENTER, icon ? (caption ? 25 : 29) : 21, { size: value.length > 4 ? 17 : 22, bold: true, align: 'center', w: 50 });
  // An old answer writes its date there instead.
  if (caption && !(icon && p.staleDate)) p.text(caption, CENTER, icon ? 51 : 45, { size: 11, bold: true, align: 'center', w: 42 });
}

const share = (value: number | null, of: number) => (value === null ? null : value / of);
const thousands = (steps: number) => (steps < 1000 ? num(steps) : `${num(steps / 1000, 1)}k`);
const daysText = (days: number) => (days === 0 ? 'Es hoy' : days === 1 ? 'Falta 1 día' : `Faltan ${num(days)} días`);

function weekDots(p: Pen, view: TodayView) {
  p.lockTitle(weekFacts(view).text);
  const slot = p.w / 7;
  view.week.forEach((day, i) => {
    const cx = slot * (i + 0.5);
    const ran = day.status === 'done' || day.km > 0;
    p.text(weekdayShort(day.date), cx, 23, { size: 12, bold: day.date === view.date, align: 'center', w: slot - 1 });
    p.dot(cx, 53, 7.5, ran ? p.c.text : p.c.track);
    if (!ran && day.status === 'planned') p.dot(cx, 53, 3, p.c.text);
  });
}

export const LOCK_WIDGETS: readonly Widget[] = [
  { id: 'bloqueo-corrida', name: 'Corrida', theme, size: 'wide', description: 'Qué toca y a qué hora.',
    draw(p, view) {
      const run = runFacts(view);
      if (run) p.lockCard(`${run.day === 'HOY' ? 'Hoy' : 'Mañana'} · ${run.label}`, run.title, run.when);
      else p.lockCard('Corrida', 'Hoy no hay', '');
    } },
  { id: 'bloqueo-semana', name: 'Semana', theme, size: 'wide', description: 'Los siete días en puntitos.', draw: weekDots },
  { id: 'bloqueo-recuperacion', name: 'Recuperación', theme, size: 'wide', description: 'Sueño, HRV y Body Battery.',
    draw(p, { widgets: w }) { p.lockCard('Recuperación', `${whole(w.sleepScore)} · ${whole(w.hrv)} · ${whole(w.bodyBattery)}`, 'sueño · HRV · batería'); } },
  { id: 'bloqueo-sueno-ancho', name: 'Sueño, ancho', theme, size: 'wide', description: 'Horas y puntaje.',
    draw(p, view) { p.lockCard('Anoche', `${show(view.widgets.sleepHours, hoursMinutes)} · ${whole(view.widgets.sleepScore)}`, slept(lastNight(view)) ?? ''); } },
  { id: 'bloqueo-hrv-ancho', name: 'HRV, ancho', theme, size: 'wide', description: 'Con tu gráfico de dos semanas.',
    draw(p, view) {
      p.lockTitle(`HRV ${show(view.widgets.hrv, (v) => `${whole(v)} ms`)}`);
      p.spark(view.history.map((d) => d.hrv), 0, 22, p.w, 48, p.c.text);
    } },
  { id: 'bloqueo-gimnasio', name: 'Gimnasio', theme, size: 'wide', description: 'La rutina de hoy.',
    draw(p, view) { const gym = gymFacts(view); p.lockCard('Gimnasio', gym?.name ?? 'Hoy no toca', gym?.state ?? ''); } },
  { id: 'bloqueo-ultima', name: 'Última corrida', theme, size: 'wide', description: 'Distancia, ritmo y pulso.',
    draw(p, { lastRun: run }) {
      if (!run) return p.lockCard('Última corrida', 'Sin datos', '');
      const distance = km(Math.round(run.km * 10) / 10);
      p.lockCard(`Última · ${weekdayName(run.date).slice(0, 3).toLowerCase()}`, run.paceSecPerKm ? `${distance} a ${clock(run.paceSecPerKm)}` : distance, run.avgHr ? `${whole(run.avgHr)} ppm` : '');
    } },
  { id: 'bloqueo-carrera-ancho', name: 'Carrera, ancho', theme, size: 'wide', description: 'Días y meta.',
    draw(p, view) { const goal = goalFacts(view); p.lockCard(goal.label ?? 'Carrera', goal.days === null ? 'Sin fecha' : daysText(goal.days), goal.date ? shortDate(goal.date) : ''); } },

  { id: 'bloqueo-sueno', name: 'Sueño', theme, size: 'round', description: 'El puntaje de anoche.',
    draw(p, { widgets: w }) { dial(p, whole(w.sleepScore), { share: share(w.sleepScore, 100), icon: 'moon' }); } },
  { id: 'bloqueo-bateria', name: 'Body Battery', theme, size: 'round', description: 'Tu energía de la mañana.',
    draw(p, { widgets: w }) { dial(p, whole(w.bodyBattery), { share: share(w.bodyBattery, 100), icon: 'bolt' }); } },
  { id: 'bloqueo-carrera', name: 'Cuenta regresiva', theme, size: 'round', description: 'Días para la carrera.',
    draw(p, view) { const { days } = goalFacts(view); dial(p, days === 0 ? 'Hoy' : show(days, num), { icon: 'flag', caption: days === 0 ? 'carrera' : days === 1 ? 'día' : 'días' }); } },
  { id: 'bloqueo-hrv', name: 'HRV', theme, size: 'round', description: 'Dónde cae el valor de anoche en tu rango.',
    draw(p, { widgets: { hrv, hrvRange } }) { dial(p, whole(hrv), { share: hrv !== null && hrvRange ? (hrv - hrvRange[0]) / (hrvRange[1] - hrvRange[0]) : null, caption: 'HRV' }); } },
  { id: 'bloqueo-fc', name: 'FC en reposo', theme, size: 'round', description: 'Tu pulso en reposo.',
    draw(p, { widgets: w }) { dial(p, whole(w.restingHr), { icon: 'heart', caption: 'ppm' }); } },
  { id: 'bloqueo-vdot', name: 'VDOT', theme, size: 'round', description: 'Tu nivel contra la meta.',
    draw(p, view) { const goal = goalFacts(view); dial(p, decimal(goal.now), { share: goal.share, caption: 'VDOT' }); } },
  { id: 'bloqueo-carga', name: 'Carga', theme, size: 'round', description: 'Tu carga de la semana.',
    draw(p, { widgets: w }) { dial(p, decimal(w.loadRatio), { share: share(w.loadRatio, 2), caption: 'carga' }); } },
  { id: 'bloqueo-pasos', name: 'Pasos', theme, size: 'round', description: 'Los de hoy, en miles.',
    draw(p, { widgets: w }) { dial(p, show(w.steps, thousands), { share: share(w.steps, STEPS_GOAL), icon: 'shoe' }); } },
  { id: 'bloqueo-horario', name: 'Mejor horario', theme, size: 'round', description: 'A qué hora salir a correr.',
    draw(p, { bestHour }) { dial(p, bestHour?.time ?? NONE, { icon: 'sun', ...(bestHour && { caption: bestHour.tomorrow ? 'mañana' : `${Math.round(bestHour.tempC)} °C` }) }); } },
  { id: 'bloqueo-corridas', name: 'Corridas', theme, size: 'round', description: 'Las de la semana.',
    draw(p, view) { const week = weekFacts(view); dial(p, `${week.done}/${week.planned}`, { share: week.share, icon: 'run' }); } },

  { id: 'bloqueo-linea-corrida', name: 'Renglón: corrida', theme, size: 'line', description: 'Va arriba de la hora.',
    draw(p, view) { const run = runFacts(view); p.sentence(run ? `${run.label} · ${run.title}` : 'Hoy no hay corrida'); } },
  { id: 'bloqueo-linea-sueno', name: 'Renglón: sueño', theme, size: 'line', description: 'Va arriba de la hora.',
    draw(p, { widgets: w }) { p.sentence(w.sleepScore === null ? 'Sueño sin datos' : `Sueño ${whole(w.sleepScore)} · ${show(w.sleepHours, hoursMinutes)}`); } },
  { id: 'bloqueo-linea-carrera', name: 'Renglón: carrera', theme, size: 'line', description: 'Va arriba de la hora.',
    draw(p, view) { const { days } = goalFacts(view); p.sentence(days === null ? 'Sin carrera con fecha' : days === 0 ? 'Hoy es la carrera' : `${num(days)} ${days === 1 ? 'día' : 'días'} para la carrera`); } },
];
