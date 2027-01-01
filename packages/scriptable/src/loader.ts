export const BUNDLE_NAME = 'widgets.js';
/** The bundle's global name: tells it apart from an error page. */
export const BUNDLE_GLOBAL = 'falcoreWidgets';

/** What Emilio pastes in Scriptable for one widget (`sueno`, or `sueno claro` with a style). The drawings come from the panel, so design changes arrive by themselves. */
export const scriptableCode = (origin: string, key: string, widget: string): string => `// Falcore: un widget del panel. Pegalo en un script nuevo.
// La clave de acá abajo solo puede leer los datos de Hoy. No compartas este código.
const PANEL = ${JSON.stringify(origin)};
const CLAVE = ${JSON.stringify(key)};
const WIDGET = ${JSON.stringify(widget)};

const files = FileManager.local();
const path = files.joinPath(files.documentsDirectory(), "falcore-widgets.js");
try {
  const request = new Request(PANEL + "/${BUNDLE_NAME}");
  request.timeoutInterval = 10;
  const code = await request.loadString();
  if (request.response.statusCode === 200 && code.includes("${BUNDLE_GLOBAL}")) files.writeString(path, code);
} catch {
  // Sin conexión: se usan los dibujos guardados.
}
if (files.fileExists(path)) {
  await importModule(path).run(PANEL, CLAVE, WIDGET);
} else {
  const widget = new ListWidget();
  widget.addText("Sin conexión. Abrí Scriptable con internet una vez.");
  Script.setWidget(widget);
  Script.complete();
}
`;
