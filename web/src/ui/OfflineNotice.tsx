import { useEffect } from 'react';
import { api } from '../lib/api';
import { setOffline, useOffline, useOldestShown } from '../lib/connection';
import { shortDate } from '../lib/format';

const RETRY_MS = 5000;

/** "las 7:12" today, "el 4 mar a las 7:12" before. */
function savedText(iso: string): string {
  const at = new Date(iso);
  const time = `las ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
  if (at.toDateString() === new Date().toDateString()) return `de ${time}`;
  const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  return `del ${shortDate(day)} a ${time}`;
}

/** Any answer from the server ends the offline state; `api` takes care of that. */
const checkSignal = () => void api('/auth/me').catch(() => undefined);

export function OfflineNotice() {
  const offline = useOffline();
  const oldest = useOldestShown();
  useEffect(() => {
    const lost = () => setOffline(true);
    window.addEventListener('offline', lost);
    window.addEventListener('online', checkSignal);
    return () => {
      window.removeEventListener('offline', lost);
      window.removeEventListener('online', checkSignal);
    };
  }, []);
  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(checkSignal, RETRY_MS);
    return () => clearInterval(timer);
  }, [offline]);
  if (!offline) return null;
  return (
    <div className="banner warn" role="status">
      <span>Sin conexión{oldest && ` · datos ${savedText(oldest)}`}. El chat, el reloj y los cambios necesitan señal.</span>
    </div>
  );
}
