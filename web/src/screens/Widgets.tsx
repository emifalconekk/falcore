// The iPhone widgets: connect Scriptable once, then tap a widget to copy the name it goes by.
import { useEffect, useMemo, useState } from 'react';
import { drawWidget, WIDGET_STYLES, WIDGETS, type TodayView, type Widget, type WidgetSize, type WidgetTheme } from '@panel/core';
import { scriptableCode } from '@panel/scriptable';
import { api, useApi } from '../lib/api';
import { copyLater, copyText } from '../lib/clipboard';
import { CONFIRM_MS } from '../lib/durations';
import { Icon } from '../ui/Icon';
import { Pending, Screen } from '../ui/Screen';
import { useToast } from '../ui/Toast';
import { WidgetPreview } from '../ui/WidgetPreview';
import { NativeAppSetting } from './NativeAppSetting';

const SCRIPTABLE_STORE = 'https://apps.apple.com/uy/app/scriptable/id1405459188';
const SIZE_NAMES: Record<WidgetSize, string> = { small: 'Chico', medium: 'Mediano', large: 'Grande', wide: 'Ancho', round: 'Redondo', line: 'Arriba de la hora' };
const THEMES = [...new Set(WIDGETS.map((w) => w.theme))];
const DEFAULT_STYLE = WIDGET_STYLES[0]!.id;

function Connect() {
  const { data, reload } = useApi<{ connected: boolean }>('/native');
  const toast = useToast();

  async function copyCode() {
    try {
      await copyLater(api<{ token: string }>('/native/token', { method: 'POST' }).then(({ token }) => scriptableCode(location.origin, token)));
      toast('Código copiado. Pegalo en un script nuevo de Scriptable.');
      reload();
    } catch {
      toast('No se pudo copiar el código. Probá de nuevo.');
    }
  }

  async function disconnect() {
    try {
      await api('/native', { method: 'DELETE' });
      toast('Desconectado. Los widgets ya no pueden leer tus datos.');
      reload();
    } catch {
      toast('No se pudo desconectar. Probá de nuevo.');
    }
  }

  return (
    <div className="card">
      <div className="kicker"><Icon name="phone" small />Una sola vez</div>
      <ol className="steps">
        <li>Instalá <a href={SCRIPTABLE_STORE} target="_blank" rel="noreferrer">Scriptable</a> del App Store. Es gratis.</li>
        <li>Copiá el código de acá abajo.</li>
        <li>Abrí Scriptable, pegalo en un script nuevo y ponele Falcore.</li>
      </ol>
      <div className="btns">
        <button type="button" className={data?.connected ? 'btn' : 'btn pri'} onClick={copyCode}>{data?.connected ? 'Copiar el código otra vez' : 'Copiar el código'}</button>
        {/* A link, not a redirect: iOS only opens another app from a tap. */}
        <a className="btn" href="scriptable:///add">Abrir Scriptable</a>
      </div>
      <div className="mut3" style={{ marginTop: 10 }}>El código solo puede leer los datos de Hoy. No lo compartas.</div>
      {data?.connected && <button type="button" className="chip danger" style={{ marginTop: 6 }} onClick={disconnect}>Desconectar</button>}
    </div>
  );
}

function StylePicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="widget-styles" role="radiogroup" aria-label="Estilo">
      {WIDGET_STYLES.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={s.id === value} onClick={() => onChange(s.id)}>
          <i style={{ background: `linear-gradient(135deg, ${s.background.join(', ')})` }} />{s.name}
        </button>
      ))}
    </div>
  );
}

function WidgetCard({ widget, today, style }: { widget: Widget; today: TodayView; style: string }) {
  const toast = useToast();
  const onLock = widget.theme === 'Pantalla de bloqueo';
  const parameter = onLock || style === DEFAULT_STYLE ? widget.id : `${widget.id} ${style}`;
  const drawing = useMemo(() => drawWidget(widget.id, today, style)!, [widget.id, today, style]);

  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await copyText(parameter);
      setCopied((times) => times + 1);
      toast(`Copiado: ${parameter}`);
    } catch {
      toast(`No se pudo copiar. El nombre es: ${parameter}`);
    }
  }

  return (
    <button type="button" className={`widget-card ${widget.size}`} aria-label={`Copiar ${widget.name}`} onClick={copy}>
      <span className={onLock ? 'widget-lock' : undefined}><WidgetPreview drawing={drawing} /></span>
      <span className={copied ? 'widget-copied on' : 'widget-copied'} aria-hidden="true"><Icon name="check" small /></span>
      <b>{widget.name}</b>
      <span className="mut3">{SIZE_NAMES[widget.size]} · {widget.description}</span>
    </button>
  );
}

function Gallery({ today }: { today: TodayView }) {
  const [theme, setTheme] = useState<WidgetTheme>(THEMES[0]!);
  const [style, setStyle] = useState(DEFAULT_STYLE);
  return (
    <>
      <div className="card">
        <div className="kicker"><Icon name="plus" small />Por cada widget</div>
        <ol className="steps">
          <li>Tocá uno de acá abajo: se copia su nombre.</li>
          <li>En el iPhone agregá un widget de Scriptable del mismo tamaño.</li>
          <li>Mantenelo apretado, tocá Editar widget, elegí Falcore en Script y pegá el nombre en Parameter.</li>
        </ol>
      </div>
      <div className="widget-themes" role="tablist" aria-label="Temas">
        {THEMES.map((t) => <button key={t} type="button" role="tab" className="chip" aria-selected={t === theme} onClick={() => setTheme(t)}>{t}</button>)}
      </div>
      {theme === 'Pantalla de bloqueo'
        ? <div className="mut3" style={{ margin: '4px 2px 14px' }}>En la pantalla de bloqueo iOS les pone el color.</div>
        : <StylePicker value={style} onChange={setStyle} />}
      <div className="widget-grid">
        {WIDGETS.filter((w) => w.theme === theme).map((w) => <WidgetCard key={w.id} widget={w} today={today} style={style} />)}
      </div>
    </>
  );
}

export function Widgets() {
  const { data, error, reload } = useApi<TodayView>('/today');
  return (
    <Screen title="Widgets" back="/ajustes">
      <Connect />
      {data ? <Gallery today={data} /> : <Pending error={error} onRetry={reload} />}
      <details className="widget-native">
        <summary>Tengo la app Falcore Widgets</summary>
        <NativeAppSetting />
      </details>
    </Screen>
  );
}
