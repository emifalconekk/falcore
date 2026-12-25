// "Widgets del iPhone": pairs the native companion app with a one-time link.
import { useState } from 'react';
import { api, useApi } from '../lib/api';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/Toast';

export function NativeAppSetting() {
  const { data, reload } = useApi<{ connected: boolean }>('/native');
  const [code, setCode] = useState<string | null>(null);
  const toast = useToast();

  async function makeLink() {
    try {
      setCode((await api<{ code: string }>('/native/code', { method: 'POST' })).code);
    } catch {
      toast('No se pudo crear el enlace. Probá de nuevo.');
    }
  }

  async function disconnect() {
    try {
      await api('/native', { method: 'DELETE' });
      setCode(null);
      reload();
    } catch {
      toast('No se pudo desconectar. Probá de nuevo.');
    }
  }

  const note = !data ? '…'
    : code ? 'El enlace sirve una vez y vence en 5 minutos.'
      : data.connected ? 'Conectada. Los widgets solo pueden leer los datos de Hoy.'
        : 'Instalá primero la app Falcore Widgets en el iPhone y después conectala desde acá.';

  return (
    <div className="card">
      <div className="kicker"><Icon name="phone" small />Widgets del iPhone</div>
      <div className="mut3">{note}</div>
      {data && (
        <div className="btns">
          {/* A link, not a redirect: iOS only opens another app from a tap. */}
          {code
            ? <a className="btn pri" href={`falcore://pair?code=${code}`}><Icon name="phone" small />Abrir Falcore Widgets</a>
            : <button type="button" className={data.connected ? 'btn' : 'btn pri'} onClick={makeLink}><Icon name="phone" small />{data.connected ? 'Conectar de nuevo' : 'Conectar la app'}</button>}
          {data.connected && <button type="button" className="btn" onClick={disconnect}><Icon name="close" small />Desconectar</button>}
        </div>
      )}
    </div>
  );
}
