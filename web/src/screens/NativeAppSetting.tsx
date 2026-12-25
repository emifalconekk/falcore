// Pairs the native companion app with a one-time link. The gallery above it owns disconnecting, which stops both.
import { useState } from 'react';
import { api } from '../lib/api';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/Toast';

export function NativeAppSetting() {
  const [code, setCode] = useState<string | null>(null);
  const toast = useToast();

  async function makeLink() {
    try {
      setCode((await api<{ code: string }>('/native/code', { method: 'POST' })).code);
    } catch {
      toast('No se pudo crear el enlace. Probá de nuevo.');
    }
  }

  return (
    <div className="card">
      <div className="mut3">{code ? 'El enlace sirve una vez y vence en 5 minutos.' : 'Conectala desde acá con un enlace.'}</div>
      <div className="btns">
        {/* A link, not a redirect: iOS only opens another app from a tap. */}
        {code
          ? <a className="btn pri" href={`falcore://pair?code=${code}`}><Icon name="phone" small />Abrir Falcore Widgets</a>
          : <button type="button" className="btn" onClick={makeLink}><Icon name="phone" small />Conectar la app</button>}
      </div>
    </div>
  );
}
