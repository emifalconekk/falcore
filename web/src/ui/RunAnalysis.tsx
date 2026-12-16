import { useState } from 'react';
import { useRunChat } from '../lib/runChat';

/** Analizar (with an optional note) or just talk; once analyzed, the verdict and its chat. */
export function RunAnalysis({ activityId, analyzed, verdict }: { activityId: string; analyzed: boolean; verdict: string | null }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const open = useRunChat();
  const go = async (analyze?: { note: string }) => {
    setBusy(true);
    await open(activityId, analyze);
    setBusy(false);
  };
  if (analyzed) {
    return (
      <>
        {verdict && <div style={{ marginBottom: 10 }}>{verdict}</div>}
        <div className="btns"><button type="button" className="btn pri" onClick={() => void go()}>Ver análisis</button></div>
      </>
    );
  }
  return (
    <>
      <input className="input" style={{ width: '100%' }} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} aria-label="Aclaración (opcional)" placeholder="Aclaración opcional (ej.: iba con dolor de gemelo)" />
      <div className="btns" style={{ marginTop: 10 }}>
        <button type="button" className="btn pri" disabled={busy} onClick={() => void go({ note })}>{busy ? 'Analizando…' : 'Analizar'}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void go()}>Charlar sobre esto</button>
      </div>
    </>
  );
}
