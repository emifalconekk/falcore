// A pretend Scriptable that writes down what a script draws.
export type Answer = { status: number; body: string } | 'offline';
export type Phone = {
  answers: Record<string, Answer>; files: Map<string, string>; requests: { url: string; headers: Record<string, string> }[];
  parameter: string | null; family: string | null;
  widget: FakeWidget | null; drawn: string[]; presented: string | null; imported: string | null; ran: unknown[];
};
export type FakeWidget = { url?: string; refreshAfterDate?: Date; backgroundGradient?: { colors: unknown[] }; texts: string[]; images: number };

export function fakePhone(setup: Partial<Pick<Phone, 'answers' | 'parameter' | 'family' | 'files'>> = {}): Phone {
  const phone: Phone = { answers: {}, files: new Map(), requests: [], parameter: null, family: 'small', widget: null, drawn: [], presented: null, imported: null, ran: [], ...setup };
  class Shape { constructor(...values: number[]) { if (!values.every(Number.isFinite)) throw new Error(`Bad geometry: ${values.join()}`); } }
  class ListWidget {
    texts: string[] = []; images = 0;
    addText(text: string) { this.texts.push(text); return {}; }
    addImage() { this.images += 1; return { centerAlignImage() {}, applyFittingContentMode() {} }; }
    setPadding() {}
    async presentSmall() { phone.presented = 'small'; }
    async presentMedium() { phone.presented = 'medium'; }
    async presentLarge() { phone.presented = 'large'; }
  }
  class DrawContext {
    setFillColor() {} setStrokeColor() {} setLineWidth() {} fillEllipse() {} addPath() {} fillPath() {} strokePath() {}
    setFont() {} setTextColor() {} setTextAlignedLeft() {} setTextAlignedCenter() {} setTextAlignedRight() {}
    drawTextInRect(text: string) { phone.drawn.push(text); }
    getImage() { return {}; }
  }
  class Request {
    headers: Record<string, string> = {}; response = { statusCode: 0 };
    constructor(readonly url: string) {}
    async loadString() {
      phone.requests.push({ url: this.url, headers: this.headers });
      const answer = phone.answers[this.url] ?? 'offline';
      if (answer === 'offline') throw new Error('The Internet connection appears to be offline.');
      this.response = { statusCode: answer.status };
      return answer.body;
    }
  }
  const files = {
    documentsDirectory: () => '/local', joinPath: (a: string, b: string) => `${a}/${b}`,
    fileExists: (path: string) => phone.files.has(path), readString: (path: string) => phone.files.get(path)!,
    writeString: (path: string, text: string) => void phone.files.set(path, text),
  };
  Object.assign(globalThis, {
    ListWidget, DrawContext, Request, Point: Shape, Size: Shape, Rect: Shape,
    Color: class { constructor(hex: string) { if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Bad color: ${hex}`); } },
    Font: { boldSystemFont: () => ({}), systemFont: () => ({}) }, Path: class { move() {} addLine() {} addRoundedRect() {} },
    LinearGradient: class {}, FileManager: { local: () => files },
    args: { get widgetParameter() { return phone.parameter; } },
    config: { get runsInApp() { return phone.family === null; }, get widgetFamily() { return phone.family; } },
    Script: { setWidget(w: FakeWidget) { phone.widget = w; }, complete() {} },
    importModule: (path: string) => { phone.imported = phone.files.get(path) ?? null; return { run: async (...values: unknown[]) => { phone.ran = values; } }; },
  });
  return phone;
}
