import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { SessionView, Surface, TodayView } from '@panel/core';
import { api, ApiError } from '../lib/api';
import { useRunChat } from '../lib/runChat';
import { stepLines, totalMinutes } from '../lib/steps';
import { Icon } from './Icon';
import { Segmented } from './Segmented';
import { useToast } from './Toast';

const KIND_LABEL = { quality: 'Calidad', long: 'Larga', easy: 'Suave', test: 'Test' } as const;

export function SessionCard({ session, kicker, bestHour }: { session: SessionView; kicker: string; bestHour?: TodayView['bestHour'] }) {
  const [surface, setSurface] = useState<Surface>('street');
  const [sending, setSending] = useState(false);
  const toast = useToast();
  const openRunChat = useRunChat();
  const navigate = useNavigate();
  const steps = surface === 'street' ? session.street : session.treadmill;
  const minutes = totalMinutes(steps);

  async function sendToWatch() {
    setSending(true);
    try {
      await api(`/plan/sessions/${session.id}/watch`, { method: 'POST', body: JSON.stringify({ surface }) });
      toast('Listo: está en el reloj para hoy.');
    } catch (e) {
      toast(e instanceof ApiError && e.status === 503 ? 'Falta conectar Garmin.' : 'No se pudo mandar al reloj.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="card">
      <div className="kicker">
        <Icon name="run" small />
        {kicker}
        <span className={`tag ${session.status === 'done' ? 't-green' : 't-blue'}`} style={{ marginLeft: 'auto' }}>
          {session.status === 'done' ? 'Hecha' : KIND_LABEL[session.kind]}
        </span>
      </div>
      <div className="h2">{session.title}</div>
      {minutes !== null && <div className="mut" style={{ marginTop: 3 }}>{Math.round(minutes)} min en total</div>}
      <Segmented label="Dónde" value={surface} onChange={setSurface} style={{ marginTop: 12 }} options={[
        { value: 'treadmill', label: <><Icon name="tread" small />Cinta</> },
        { value: 'street', label: <><Icon name="road" small />Calle</> },
      ]} />
      <ol className="steps">
        {stepLines(steps, surface).map((line, i) => <li key={i}>{line}</li>)}
      </ol>
      {bestHour && (
        <>
          <div className="divider" />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="kicker" style={{ margin: 0 }}><Icon name="sun" small />Mejor horario</div>
            <span className="mut"><b style={{ color: 'var(--tx)' }}>{bestHour.time}</b> · {Math.round(bestHour.tempC)} °C{bestHour.dewC !== undefined && ` · rocío ${Math.round(bestHour.dewC)} °C`}</span>
          </div>
        </>
      )}
      {session.status === 'done' && session.activityId && (
        <div className="btns">
          <button type="button" className="btn" aria-label="Chatear sobre esto" onClick={() => void openRunChat(session.activityId!)}><Icon name="chat" />Charlar sobre esto</button>
        </div>
      )}
      {session.status !== 'done' && (
        <div className="btns">
          <button type="button" className="btn pri" onClick={sendToWatch} disabled={sending}>
            <Icon name="watch" />{sending ? 'Mandando…' : 'Mandar al reloj'}
          </button>
          <button type="button" className="btn icon" aria-label="Chatear sobre esto" onClick={() => navigate(`/chat/nueva?sesion=${session.id}`)}>
            <Icon name="chat" />
          </button>
        </div>
      )}
    </div>
  );
}
