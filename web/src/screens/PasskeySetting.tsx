// "Entrar con Face ID": saves this iPhone's passkey, so a new sign-in does not need the setup code.
import { useState } from 'react';
import { browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { api, useApi } from '../lib/api';
import { registerPasskey, wasCancelled } from '../lib/passkey';
import { useToast } from '../ui/Toast';

export function PasskeySetting() {
  const { data, reload } = useApi<{ registered: boolean }>('/auth/passkey');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (!browserSupportsWebAuthn()) return null;

  async function run(action: () => Promise<unknown>, problem: string) {
    setBusy(true);
    try {
      await action();
      reload();
    } catch (e) {
      if (!wasCancelled(e)) toast(problem);
    } finally {
      setBusy(false);
    }
  }
  const turnOn = () => run(registerPasskey, 'No se pudo activar Face ID. Probá de nuevo.');
  const turnOff = () => run(() => api('/auth/passkey', { method: 'DELETE' }), 'No se pudo quitar Face ID. Probá de nuevo.');

  return (
    <div className="card">
      <div className="card-title">Entrar con Face ID</div>
      <div className="mut3">
        {!data ? '…' : data.registered ? 'Activado. Si se cierra la sesión, entrás con Face ID. El código sigue sirviendo.' : 'Para volver a entrar sin escribir el código.'}
      </div>
      {data && (
        <div className="btns">
          {data.registered
            ? <button type="button" className="btn" onClick={turnOff} disabled={busy}>Quitar Face ID</button>
            : <button type="button" className="btn pri" onClick={turnOn} disabled={busy}>Activar Face ID</button>}
        </div>
      )}
    </div>
  );
}
