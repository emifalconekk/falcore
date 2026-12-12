import { useState } from 'react';
import { api } from '../lib/api';
import { Icon } from '../ui/Icon';
import { Screen } from '../ui/Screen';

/** First visit on a device: the setup code turns into a long-lived session cookie. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    try {
      await api('/auth/login', { method: 'POST', body: JSON.stringify({ code }) });
      onSignedIn();
    } catch {
      setError('Código incorrecto.');
    }
  }
  return (
    <Screen title="Falcore">
      <form className="card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="kicker"><Icon name="db" small />Entrar en este dispositivo</div>
        <input className="input" type="password" autoComplete="current-password" aria-label="Código" placeholder="Código" value={code} onChange={(e) => setCode(e.target.value)} />
        {error && <div className="err" role="alert">{error}</div>}
        <div className="btns"><button type="submit" className="btn pri">Entrar</button></div>
      </form>
    </Screen>
  );
}
