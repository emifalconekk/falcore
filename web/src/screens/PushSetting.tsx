// "Avisos en el celular": subscribes this phone to the panel's notices.
import { useEffect, useState } from 'react';
import { api, useApi } from '../lib/api';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/Toast';

type State = 'unsupported' | 'off' | 'on' | 'blocked';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function PushSetting() {
  const { data } = useApi<{ publicKey: string | null }>('/push/key');
  const [state, setState] = useState<State>(supported() ? 'off' : 'unsupported');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!supported()) return;
    if (Notification.permission === 'denied') { setState('blocked'); return; }
    void navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => s && setState('on'));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== 'granted') { setState('blocked'); return; }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data!.publicKey!) });
      await api('/push/subscription', { method: 'POST', body: JSON.stringify(subscription.toJSON()) });
      setState('on');
      toast('Listo: los avisos quedaron activados en este celular.');
    } catch {
      toast('No se pudieron activar los avisos.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (subscription) {
      await api('/push/subscription', { method: 'DELETE', body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => undefined);
      await subscription.unsubscribe();
    }
    setState('off');
  }

  const note = !data ? '…'
    : !data.publicKey ? 'Falta configurar las notificaciones en el servidor.'
      : state === 'unsupported' ? 'En el iPhone, primero agregá Falcore a la pantalla de inicio y abrilo desde ahí.'
        : state === 'blocked' ? 'Las notificaciones están bloqueadas: activalas en los ajustes del iPhone.'
          : 'A las 20, si mañana hay tormenta, lluvia fuerte, viento, calor o frío sobre tu corrida. También una hora antes de acostarte, si la HRV, el sueño o la carga se salen de lo normal, y cuando termina un análisis que dejaste escribiéndose.';

  return (
    <div className="card">
      <div className="kicker"><Icon name="bell" small />Avisos en el celular</div>
      <div className="mut3">{note}</div>
      {data?.publicKey && (state === 'off' || state === 'on') && (
        <div className="btns">
          {state === 'off'
            ? <button type="button" className="btn pri" onClick={turnOn} disabled={busy}><Icon name="bell" small />Activar avisos</button>
            : <button type="button" className="btn" onClick={turnOff}><Icon name="close" small />Apagar avisos</button>}
        </div>
      )}
    </div>
  );
}
