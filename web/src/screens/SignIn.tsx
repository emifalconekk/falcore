import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { signInWithPasskey, wasCancelled } from '../lib/passkey';
import { shake } from '../lib/shake';
import { Icon } from '../ui/Icon';
import { Screen } from '../ui/Screen';

/** First visit on a device: Face ID or the setup code turn into a long-lived session cookie. */
export function SignIn({ passkey, onSignedIn }: { passkey: boolean; onSignedIn: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [badCode, setBadCode] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  async function submit() {
    try {
      await api('/auth/login', { method: 'POST', body: JSON.stringify({ code }) });
      onSignedIn();
    } catch {
      setError('Código incorrecto.');
      setBadCode(true);
      shake(field.current);
    }
  }
  async function useFaceId() {
    setError(null);
    try {
      await signInWithPasskey();
      onSignedIn();
    } catch (e) {
      if (!wasCancelled(e)) setError('No se pudo entrar con Face ID. Probá de nuevo o usá el código.');
    }
  }
  return (
    <Screen title="Falcore">
      {passkey && <div className="btns" style={{ margin: '0 0 16px' }}><button type="button" className="btn pri" onClick={() => void useFaceId()}>Usar Face ID</button></div>}
      <form className="card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="kicker"><Icon name="db" small />Entrar en este dispositivo</div>
        <input ref={field} aria-invalid={badCode} className="input" type="password" autoComplete="current-password" aria-label="Código" placeholder="Código" value={code} onChange={(e) => { setCode(e.target.value); setError(null); setBadCode(false); }} />
        {error && <div className="err" role="alert">{error}</div>}
        <div className="btns"><button type="submit" className={passkey ? 'btn' : 'btn pri'}>Entrar</button></div>
      </form>
    </Screen>
  );
}
