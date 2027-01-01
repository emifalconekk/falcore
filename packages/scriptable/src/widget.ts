// Runs inside Scriptable: asks the panel for Today, draws the widget the person named and hands it to iOS.
import { drawWidget, shortDate, WIDGETS, WIDGET_STYLES, type TodayView, type Widget, type WidgetSize } from '@panel/core';
import { paint } from './paint';

const FAMILIES: Record<string, { size: WidgetSize; first: string }> = {
  small: { size: 'small', first: 'corrida-chico' }, medium: { size: 'medium', first: 'corrida-mediano' }, large: { size: 'large', first: 'resumen' },
  accessoryRectangular: { size: 'wide', first: 'bloqueo-corrida' }, accessoryCircular: { size: 'round', first: 'bloqueo-sueno' }, accessoryInline: { size: 'line', first: 'bloqueo-linea-corrida' },
};
const SIZE_NAMES: Record<WidgetSize, string> = {
  small: 'el tamaño chico', medium: 'el tamaño mediano', large: 'el tamaño grande', wide: 'el tamaño ancho de bloqueo', round: 'el tamaño redondo de bloqueo', line: 'el renglón arriba de la hora',
};
/** Opened inside Scriptable there is no widget on the screen: its preview has only these three sizes. */
const PREVIEWS: Record<WidgetSize, 'presentSmall' | 'presentMedium' | 'presentLarge'> = {
  small: 'presentSmall', medium: 'presentMedium', large: 'presentLarge', wide: 'presentSmall', round: 'presentSmall', line: 'presentSmall',
};
const REFRESH_MS = 30 * 60_000;

/** A problem the person can fix, in their words. */
class Notice extends Error {}

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** `family` is null inside Scriptable, where any size fits. */
function chosen(named: string, family: { size: WidgetSize; first: string } | null): { widget: Widget; style: string } {
  const { first } = family ?? FAMILIES.large!;
  const [name = first, style = ''] = plain(named).split(/\s+/).filter(Boolean);
  const isStyle = WIDGET_STYLES.some((s) => s.id === name);
  const id = isStyle ? first : name;
  const widget = WIDGETS.find((w) => w.id === id);
  if (!widget) throw new Notice(`No conozco "${name}". Copiá su script desde Ajustes en Falcore.`);
  if (family && widget.size !== family.size) throw new Notice(`"${name}" es para ${SIZE_NAMES[widget.size]}.`);
  return { widget, style: isStyle ? name : style };
}

async function readToday(origin: string, key: string): Promise<{ view: TodayView; staleDate: string | null }> {
  const files = FileManager.local();
  const path = files.joinPath(files.documentsDirectory(), 'falcore-today.json');
  const request = new Request(`${origin}/api/native/today`);
  request.headers = { Authorization: `Bearer ${key}` };
  request.timeoutInterval = 10;
  try {
    const text = await request.loadString();
    if (request.response.statusCode === 401) throw new Notice('Falcore está desconectado. Copiá de nuevo su script desde Ajustes.');
    if (request.response.statusCode === 200) {
      const view = JSON.parse(text) as TodayView;
      files.writeString(path, text);
      return { view, staleDate: null };
    }
  } catch (error) {
    if (error instanceof Notice) throw error;
  }
  if (!files.fileExists(path)) throw new Notice('Sin conexión y sin datos guardados todavía.');
  const view = JSON.parse(files.readString(path)) as TodayView;
  return { view, staleDate: shortDate(view.date) };
}

/** Apple does not document this link: it opens the web app added from Safari, where https opens a Safari tab. */
const installedApp = (origin: string) => `${origin.replace(/^https?:/, 'webapp:')}/`;

/** `copied` is the widget the script was copied for; a name typed in Parameter wins. */
export async function run(origin: string, key: string, copied = ''): Promise<void> {
  const widget = new ListWidget();
  let present: (typeof PREVIEWS)[WidgetSize] = 'presentLarge';
  try {
    const { widget: which, style } = chosen(args.widgetParameter?.trim() || copied, config.runsInApp ? null : FAMILIES[config.widgetFamily ?? ''] ?? FAMILIES.large!);
    present = PREVIEWS[which.size];
    const { view, staleDate } = await readToday(origin, key);
    paint(widget, drawWidget(which.id, view, style, staleDate)!, which.size);
  } catch (error) {
    if (!(error instanceof Notice)) throw error;
    widget.addText(error.message).minimumScaleFactor = 0.6;
  }
  widget.url = installedApp(origin);
  widget.refreshAfterDate = new Date(Date.now() + REFRESH_MS);
  Script.setWidget(widget);
  if (config.runsInApp) await widget[present]();
  Script.complete();
}
