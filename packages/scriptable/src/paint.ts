import type { Drawing, Shape, WidgetSize } from '@panel/core';

// Drawn a little larger than the frame, so the biggest iPhones don't stretch it.
const SCALE = 1.15;

const colorOf = (hex: string) => new Color(hex.slice(0, 7), hex.length > 7 ? parseInt(hex.slice(7), 16) / 255 : 1);
const isOpaque = (hex: string) => hex.length === 7;
const at = (value: number) => value * SCALE;

function dot(canvas: DrawContext, x: number, y: number, r: number, color: Color) {
  canvas.setFillColor(color);
  canvas.fillEllipse(new Rect(at(x - r), at(y - r), at(2 * r), at(2 * r)));
}

function line(canvas: DrawContext, { points, width, color }: Extract<Shape, { kind: 'line' }>) {
  const path = new Path();
  const ink = colorOf(color);
  for (let i = 0; i < points.length; i += 2) {
    const point = new Point(at(points[i]!), at(points[i + 1]!));
    if (i) path.addLine(point);
    else path.move(point);
    // Scriptable has no round ends or corners: a dot on each point makes them. See-through lines would show the overlap.
    if (isOpaque(color)) dot(canvas, points[i]!, points[i + 1]!, width / 2, ink);
  }
  canvas.addPath(path);
  canvas.setStrokeColor(ink);
  canvas.setLineWidth(at(width));
  canvas.strokePath();
}

function text(canvas: DrawContext, { x, y, w, size, bold, color, align, text: words }: Extract<Shape, { kind: 'text' }>) {
  // The width is an estimate; without this room a word could wrap and vanish.
  const room = w * 0.2 + 6;
  const left = align === 'left' ? x : align === 'right' ? x - w - room : x - w / 2 - room / 2;
  canvas.setFont(bold ? Font.boldSystemFont(at(size)) : Font.systemFont(at(size)));
  canvas.setTextColor(colorOf(color));
  if (align === 'left') canvas.setTextAlignedLeft();
  else if (align === 'right') canvas.setTextAlignedRight();
  else canvas.setTextAlignedCenter();
  canvas.drawTextInRect(words, new Rect(at(left), at(y), at(w + room), at(size * 1.35)));
}

function shape(canvas: DrawContext, s: Shape) {
  if (s.kind === 'text') return text(canvas, s);
  if (s.kind === 'line') return line(canvas, s);
  if (s.kind === 'dot') return dot(canvas, s.x, s.y, s.r, colorOf(s.fill));
  const path = new Path();
  path.addRoundedRect(new Rect(at(s.x), at(s.y), at(s.w), at(s.h)), at(s.r), at(s.r));
  canvas.addPath(path);
  canvas.setFillColor(colorOf(s.fill));
  canvas.fillPath();
}

export function paint(widget: ListWidget, drawing: Drawing, size: WidgetSize): void {
  const [first] = drawing.shapes;
  // iOS draws the line above the clock itself and only takes text.
  if (size === 'line' && first?.kind === 'text') return void widget.addText(first.text);
  const canvas = new DrawContext();
  canvas.size = new Size(at(drawing.w), at(drawing.h));
  canvas.opaque = false;
  canvas.respectScreenScale = true;
  for (const s of drawing.shapes) shape(canvas, s);
  if (drawing.background.length) {
    const gradient = new LinearGradient();
    gradient.colors = drawing.background.map((c) => colorOf(c));
    gradient.locations = drawing.background.map((_, i) => i / (drawing.background.length - 1));
    gradient.startPoint = new Point(0, 0);
    gradient.endPoint = new Point(1, 1);
    widget.backgroundGradient = gradient;
  }
  widget.setPadding(0, 0, 0, 0);
  const image = widget.addImage(canvas.getImage());
  image.centerAlignImage();
  image.applyFittingContentMode();
}
