// The part of Scriptable's own classes that the widgets use. Its docs: https://scriptable.app
declare class Color { constructor(hex: string, alpha?: number) }
declare class Point { constructor(x: number, y: number) }
declare class Size { constructor(width: number, height: number) }
declare class Rect { constructor(x: number, y: number, width: number, height: number) }
declare class Font { static boldSystemFont(size: number): Font; static systemFont(size: number): Font }
declare class Path { move(p: Point): void; addLine(p: Point): void; addRoundedRect(r: Rect, cornerWidth: number, cornerHeight: number): void }
declare class LinearGradient { colors: Color[]; locations: number[]; startPoint: Point; endPoint: Point }
declare class Image { private readonly image: true }
declare class DrawContext {
  size: Size; opaque: boolean; respectScreenScale: boolean;
  setFillColor(c: Color): void; setStrokeColor(c: Color): void; setLineWidth(w: number): void;
  fillEllipse(r: Rect): void; addPath(p: Path): void; fillPath(): void; strokePath(): void;
  setFont(f: Font): void; setTextColor(c: Color): void;
  setTextAlignedLeft(): void; setTextAlignedCenter(): void; setTextAlignedRight(): void;
  drawTextInRect(text: string, r: Rect): void; getImage(): Image;
}
declare class WidgetText { font: Font; textColor: Color; minimumScaleFactor: number }
declare class WidgetImage { centerAlignImage(): void; applyFittingContentMode(): void }
declare class ListWidget {
  url: string; refreshAfterDate: Date; backgroundGradient: LinearGradient;
  addText(text: string): WidgetText; addImage(image: Image): WidgetImage;
  setPadding(top: number, leading: number, bottom: number, trailing: number): void;
  presentSmall(): Promise<void>; presentMedium(): Promise<void>; presentLarge(): Promise<void>;
}
declare class Request {
  constructor(url: string);
  headers: Record<string, string>; timeoutInterval: number; response: { statusCode: number };
  loadString(): Promise<string>;
}
declare class FileManager {
  static local(): FileManager;
  documentsDirectory(): string; joinPath(a: string, b: string): string;
  fileExists(path: string): boolean; readString(path: string): string; writeString(path: string, text: string): void;
}
declare const args: { widgetParameter: string | null };
declare const config: { runsInApp: boolean; widgetFamily: string | null };
declare const Script: { setWidget(w: ListWidget): void; complete(): void };
