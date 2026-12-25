// Widgets are lists of simple shapes, so the panel (SVG) and Scriptable (its drawing canvas) show the same thing.
import { ICONS, type IconName } from './icons';
import type { Palette } from './styles';

/** Colors are #rrggbb or #rrggbbaa. A text's `x, y` is the top corner of its box, on the side it is aligned to. */
export type Shape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; fill: string }
  | { kind: 'dot'; x: number; y: number; r: number; fill: string }
  | { kind: 'line'; points: number[]; width: number; color: string }
  | { kind: 'text'; x: number; y: number; w: number; size: number; bold: boolean; color: string; align: Align; text: string };
export type Align = 'left' | 'center' | 'right';
type TextOptions = { size?: number; bold?: boolean; color?: string; align?: Align; w?: number; lines?: number };

const WIDE = /[mwMWÑ%@—]/;
const NARROW = /[iljtfrI1.,:;'!|()·\s]/;

/** Neither canvas can measure text the same way, so widths are estimated, a little on the wide side. */
export function textWidth(text: string, size: number, bold: boolean): number {
  const units = [...text].reduce((sum, c) => sum + (WIDE.test(c) ? 0.88 : NARROW.test(c) ? 0.33 : /[A-ZÁÉÍÓÚ]/.test(c) ? 0.69 : 0.585), 0);
  return units * size * (bold ? 1.03 : 0.97);
}

const MIN_SHRINK = 0.72;

function wrap(text: string, w: number, size: number, bold: boolean): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && textWidth(joined, size, bold) <= w) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

function cut(text: string, w: number, size: number, bold: boolean): string {
  if (textWidth(text, size, bold) <= w) return text;
  let short = text;
  while (short.length > 1 && textWidth(`${short}…`, size, bold) > w) short = short.slice(0, -1).trimEnd();
  return `${short}…`;
}

const PAD = 15;

export class Pen {
  readonly shapes: Shape[] = [];
  dated = false;
  constructor(readonly w: number, readonly h: number, readonly c: Palette, readonly staleDate: string | null = null) {}

  /** Writes inside `w`: shrinks first, then cuts with an ellipsis. Returns where the text ends, down or to the right. */
  text(text: string, x: number, y: number, { size = 13, bold = false, color = this.c.text, align = 'left', w, lines = 1 }: TextOptions = {}): { right: number; bottom: number } {
    const width = w ?? (align === 'left' ? this.w - PAD - x : align === 'right' ? x - PAD : this.w - 2 * PAD);
    let fitted = size;
    const fits = () => { const l = wrap(text, width, fitted, bold); return l.length <= lines && l.every((line) => textWidth(line, fitted, bold) <= width); };
    while (!fits() && fitted > size * MIN_SHRINK) fitted -= 0.5;
    const wrapped = wrap(text, width, fitted, bold);
    const shown = lines === 1 ? [cut(text, width, fitted, bold)] : [...wrapped.slice(0, lines - 1), ...(wrapped.length >= lines ? [cut(wrapped.slice(lines - 1).join(' '), width, fitted, bold)] : [])];
    shown.forEach((line, i) => this.shapes.push({ kind: 'text', x, y: y + i * fitted * 1.18, w: width, size: fitted, bold, color, align, text: line }));
    return { right: x + Math.max(...shown.map((line) => textWidth(line, fitted, bold))), bottom: y + shown.length * fitted * 1.18 };
  }

  rect(x: number, y: number, w: number, h: number, r: number, fill: string) {
    if (w > 0 && h > 0) this.shapes.push({ kind: 'rect', x, y, w, h, r: Math.min(r, w / 2, h / 2), fill });
  }
  dot(x: number, y: number, r: number, fill: string) { this.shapes.push({ kind: 'dot', x, y, r, fill }); }
  line(points: number[], width: number, color: string) { this.shapes.push({ kind: 'line', points, width, color }); }

  icon(name: IconName, x: number, y: number, size: number, color = this.c.soft) {
    const scale = size / 24;
    for (const stroke of ICONS[name]) this.line(stroke.map((v, i) => v * scale + (i % 2 ? y : x)), Math.max(1.2, 1.9 * scale), color);
  }

  /** An old answer carries its date where the title goes. A `pill` is a colored label in the corner. */
  header(icon: IconName, title: string, right?: string, pill?: string) {
    this.dated = true;
    const edge = this.w - PAD;
    const rightWidth = right ? textWidth(right, 11.5, true) + (pill ? 16 : 2) : 0;
    this.icon(icon, PAD, PAD, 15);
    const dated = title === 'HOY' ? this.staleDate : `${this.staleDate} · ${title}`;
    this.text((this.staleDate && dated) || title, PAD + 21, PAD + 0.5, { size: 11, bold: true, color: this.c.soft, w: edge - rightWidth - 6 - PAD - 21 });
    if (!right) return;
    if (pill) this.rect(edge - rightWidth, PAD - 3, rightWidth, 20, 9, `${pill}38`);
    this.text(right, edge - (pill ? 8 : 0), PAD, { size: 11.5, bold: true, color: pill ?? this.c.soft, align: 'right', w: rightWidth });
  }

  footer(text: string, { icon, color = this.c.soft, bold = false }: { icon?: IconName; color?: string; bold?: boolean } = {}) {
    if (icon) this.icon(icon, PAD, this.h - 31, 16, color);
    this.text(text, PAD + (icon ? 22 : 0), this.h - 31, { size: 13, color, bold });
  }

  private arc(cx: number, cy: number, r: number, from: number, sweep: number, width: number, color: string) {
    const steps = Math.max(2, Math.ceil(sweep / 6));
    this.line(Array.from({ length: steps + 1 }, (_, i) => ((from + (sweep * i) / steps) * Math.PI) / 180).flatMap((a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]), width, color);
  }

  /** A dial open at the bottom. */
  gauge(cx: number, cy: number, r: number, width: number, share: number | null, color: string) {
    this.arc(cx, cy, r, 135, 270, width, this.c.track);
    if (share) this.arc(cx, cy, r, 135, 270 * Math.min(1, Math.max(0.02, share)), width, color);
  }

  rings(cx: number, cy: number, outer: number, rings: { share: number | null; color: string }[]) {
    rings.forEach(({ share, color }, i) => {
      const r = outer - 5 - i * 13;
      this.arc(cx, cy, r, -90, 360, 10, `${color}38`);
      if (share) this.arc(cx, cy, r, -90, 360 * Math.min(1, share), 10, color);
    });
  }

  /** The last bar is today, in full color. */
  bars(values: (number | null)[], x: number, y: number, w: number, h: number, color: string, labels: string[]) {
    if (!values.some((v) => v !== null)) return this.empty(x, y, w, h);
    const top = Math.max(1, ...values.map((v) => v ?? 0));
    const slot = w / values.length;
    const bar = slot - Math.min(8, slot * 0.25);
    values.forEach((v, i) => {
      const height = Math.max(3, ((v ?? 0) / top) * h);
      const left = x + i * slot + (slot - bar) / 2;
      this.rect(left, y + h - height, bar, height, 4, v ? (i === values.length - 1 ? color : `${color}80`) : this.c.track);
      this.text(labels[i]!, x + i * slot + slot / 2, y + h + 4, { size: 10.5, bold: true, color: this.c.soft, align: 'center', w: slot });
    });
  }

  /** A trend with a dot on its last value; `band` paints a range behind it. */
  spark(values: (number | null)[], x: number, y: number, w: number, h: number, color: string, band?: readonly [number, number] | null) {
    const known = values.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
    if (known.length < 2) return this.empty(x, y, w, h);
    const all = [...known.map((k) => k.v), ...(band ?? [])];
    const low = Math.min(...all);
    const span = Math.max(...all) - low || 1;
    const px = (i: number) => x + 5 + (i * (w - 10)) / (values.length - 1);
    const py = (v: number) => y + h - 5 - ((v - low) * (h - 10)) / span;
    if (band) this.rect(x, py(band[1]), w, py(band[0]) - py(band[1]), 5, `${color}2b`);
    this.line(known.flatMap(({ v, i }) => [px(i), py(v)]), 2.5, color);
    const last = known.at(-1)!;
    this.dot(px(last.i), py(last.v), 4.2, color);
  }

  empty(x: number, y: number, w: number, h: number) {
    this.text('Todavía sin datos', x + w / 2, y + h / 2 - 8, { size: 12, color: this.c.soft, align: 'center', w });
  }

  progress(x: number, y: number, w: number, h: number, share: number | null, color: string) {
    this.rect(x, y, w, h, h / 2, this.c.track);
    this.rect(x, y, w * Math.min(1, Math.max(0, share ?? 0)), h, h / 2, color);
  }

  row(label: string, value: string, x: number, y: number, w: number, { size = 13, dot, color }: { size?: number; dot?: string; color?: string } = {}) {
    const left = dot ? 14 : 0;
    if (dot) this.dot(x + 4, y + size * 0.6, 4, dot);
    const valueWidth = Math.min(w * 0.68, textWidth(value, size, true) + 2);
    this.text(value, x + w, y, { size, bold: true, align: 'right', w: valueWidth, ...(color && { color }) });
    this.text(label, x + left, y, { size, w: w - left - valueWidth - 5 });
  }

  /** Big numbers side by side, each over its name. */
  stats(items: [value: string, name: string][], x: number, y: number, w: number) {
    const slot = w / items.length;
    items.forEach(([value, name], i) => {
      this.text(value, x + i * slot, y, { size: 19, bold: true, w: slot - 6 });
      this.text(name, x + i * slot, y + 23, { size: 11.5, color: this.c.soft, w: slot - 6 });
    });
  }

  divider(y: number) { this.rect(PAD, y, this.w - 2 * PAD, 1, 0, this.c.track); }

  /** Three lines for the wide lock-screen slot. */
  lockCard(title: string, value: string, note: string) {
    this.lockTitle(title);
    this.text(value, 1, 20, { size: 20, bold: true, w: this.w - 2 });
    this.text(note, 1, 51, { size: 13, w: this.w - 2 });
  }

  lockTitle(title: string) {
    this.dated = true;
    this.text(this.staleDate ? `${this.staleDate} · ${title}` : title, 1, 2, { size: 13, bold: true, w: this.w - 2 });
  }

  /** The line above the clock. iOS writes it itself, so it is only a text. */
  sentence(text: string) {
    this.dated = true;
    this.shapes.push({ kind: 'text', x: 0, y: 0, w: this.w, size: 15, bold: true, color: this.c.text, align: 'left', text: this.staleDate ? `${this.staleDate}: ${text}` : text });
  }

  /** For drawings without a title: a small date at the bottom when the answer is old. */
  finish() {
    if (this.staleDate && !this.dated) this.text(this.staleDate, this.w / 2, this.h - 11.5, { size: 9, bold: true, color: this.c.soft, align: 'center', w: 40 });
  }
}
