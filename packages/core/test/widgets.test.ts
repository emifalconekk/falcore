import { describe, expect, it } from 'vitest';
import { drawWidget, WIDGETS, WIDGET_STYLES, type Shape } from '../src';
import { emptyToday, invented } from './helpers/today-view';

const texts = (id: string, view = invented(), staleDate: string | null = null) =>
  drawWidget(id, view, 'noche', staleDate)!.shapes.filter((s) => s.kind === 'text').map((s) => s.text);
const said = (id: string, view = invented()) => texts(id, view).join(' ');

/** The box each shape covers, with text on one line. */
function box(s: Shape): [left: number, top: number, right: number, bottom: number] {
  if (s.kind === 'rect') return [s.x, s.y, s.x + s.w, s.y + s.h];
  if (s.kind === 'dot') return [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r];
  if (s.kind === 'line') {
    const xs = s.points.filter((_, i) => i % 2 === 0);
    const ys = s.points.filter((_, i) => i % 2 === 1);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const left = s.align === 'left' ? s.x : s.align === 'right' ? s.x - s.w : s.x - s.w / 2;
  return [left, s.y, left + s.w, s.y + s.size * 1.18];
}

describe('widgets', () => {
  it('have unique short names that are easy to type', () => {
    const ids = WIDGETS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it('there are 41 for the home screen', () => {
    expect(WIDGETS.filter((w) => w.theme !== 'Pantalla de bloqueo')).toHaveLength(41);
  });

  it('there are 21 for the lock screen, in one color and without background', () => {
    const lock = WIDGETS.filter((w) => w.theme === 'Pantalla de bloqueo');
    expect(lock).toHaveLength(21);
    for (const { id } of lock) {
      const { background, shapes } = drawWidget(id, invented(), 'claro')!;
      expect(background).toEqual([]);
      for (const s of shapes) expect(s.kind === 'text' || s.kind === 'line' ? s.color : s.fill).toMatch(/^#ffffff/);
    }
  });

  it('the line above the clock is a single text', () => {
    for (const { id } of WIDGETS.filter((w) => w.size === 'line')) expect(texts(id)).toHaveLength(1);
    expect(texts('bloqueo-linea-sueno')).toEqual(['Sueño 84 · 7 h 24']);
    expect(texts('bloqueo-linea-carrera')).toEqual(['56 días para la carrera']);
  });

  describe.each(WIDGETS.map((w) => [w.id] as const))('%s', (id) => {
    it.each([['full', invented()], ['empty', emptyToday()]])('draws inside its frame with %s data', (_, view) => {
      for (const style of WIDGET_STYLES) {
        const drawing = drawWidget(id, view, style.id)!;
        expect(drawing.shapes.length).toBeGreaterThan(0);
        for (const shape of drawing.shapes) {
          const [left, top, right, bottom] = box(shape);
          const where = JSON.stringify(shape);
          expect([left, top, right, bottom].every(Number.isFinite), where).toBe(true);
          expect(left, where).toBeGreaterThanOrEqual(0);
          expect(top, where).toBeGreaterThanOrEqual(0);
          expect(right, where).toBeLessThanOrEqual(drawing.w);
          expect(bottom, where).toBeLessThanOrEqual(drawing.h);
        }
      }
    });

    it('never writes a broken value', () => {
      for (const view of [invented(), emptyToday()]) expect(texts(id, view).join(' ')).not.toMatch(/NaN|undefined|null|Infinity/);
    });

    it('shows the date of an old answer', () => {
      expect(texts(id, invented(), '5 mar').join(' ')).toContain('5 mar');
    });
  });

  it('writes today\'s numbers', () => {
    expect(said('sueno')).toContain('84');
    expect(said('sueno')).toContain('7 h 24');
    expect(said('corrida-chico')).toContain('5 × 3 min a ritmo 5K');
    expect(said('corrida-chico')).toContain('20:00 · 21 °C');
    expect(said('cuenta-regresiva')).toContain('56');
    expect(said('vdot')).toContain('42,3');
    expect(said('semana')).toContain('6,2 km · 1 de 3');
    expect(said('peso')).toContain('77,5');
    expect(said('gimnasio')).toContain('Por hacer');
  });

  it('does not say there is no run when only the forecast is missing', () => {
    expect(said('mejor-horario', { ...invented(), bestHour: null })).toContain('Sin pronóstico');
    expect(said('mejor-horario', { ...invented(), bestHour: null, run: null })).toContain('Hoy no hay corrida');
  });

  it('a finished run shows what was run instead of the plan', () => {
    const view = invented();
    view.upcoming!.finished = { analyzed: false, verdict: null, km: 6.4, durationSec: 2304, paceSecPerKm: 360, avgHr: 150 };
    expect(said('corrida-chico', view)).toContain('Hecha');
    expect(said('corrida-chico', view)).toContain('6,4 km');
  });

  it('tells tomorrow\'s run apart from today\'s', () => {
    const view = invented();
    view.upcoming!.day = 'tomorrow';
    expect(said('corrida-chico', view)).toContain('MAÑANA');
    expect(said('corrida-chico', view)).not.toContain('20:00');
  });

  it('an unknown name or style draws nothing or falls back to the first style', () => {
    expect(drawWidget('no-existe', invented(), 'noche')).toBeNull();
    expect(drawWidget('sueno', invented(), 'no-existe')!.background).toEqual(WIDGET_STYLES[0]!.background);
  });
});
