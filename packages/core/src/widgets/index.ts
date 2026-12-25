import type { TodayView } from '../api';
import { HOME_WIDGETS, type Widget, type WidgetSize } from './home';
import { LOCK_WIDGETS } from './lock';
import { Pen, type Shape } from './pen';
import { LOCK_PALETTE, WIDGET_STYLES } from './styles';

export type { Align, Shape } from './pen';
export type { Widget, WidgetSize, WidgetTheme } from './home';
export { WIDGET_STYLES, type WidgetStyle } from './styles';

export const WIDGETS: readonly Widget[] = [...HOME_WIDGETS, ...LOCK_WIDGETS];

const FRAMES: Record<WidgetSize, readonly [w: number, h: number]> = {
  small: [158, 158], medium: [338, 158], large: [338, 354], wide: [160, 72], round: [72, 72], line: [240, 20],
};

/** A lock-screen drawing has no background: the photo shows through. */
export type Drawing = { w: number; h: number; background: readonly string[]; shapes: Shape[] };

/** Draws one widget, or null when no widget has that name. `staleDate` marks an old answer, like "5 mar". */
export function drawWidget(id: string, view: TodayView, styleId: string, staleDate: string | null = null): Drawing | null {
  const widget = WIDGETS.find((w) => w.id === id);
  if (!widget) return null;
  const style = WIDGET_STYLES.find((s) => s.id === styleId) ?? WIDGET_STYLES[0]!;
  const [w, h] = FRAMES[widget.size];
  const onLock = widget.theme === 'Pantalla de bloqueo';
  const pen = new Pen(w, h, onLock ? LOCK_PALETTE : style.palette, staleDate);
  widget.draw(pen, view);
  pen.finish();
  return { w, h, background: onLock ? [] : style.background, shapes: pen.shapes };
}
