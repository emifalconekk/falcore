import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { SessionView, Surface, TodayView, WeatherAlert } from '@panel/core';
import { api, ApiError } from '../lib/api';
import { useRunChat } from '../lib/runChat';
import { stepLines, totalMinutes } from '../lib/steps';
import { Icon } from './Icon';
import { RunAnalysis } from './RunAnalysis';
import { Segmented } from './Segmented';
import { useToast } from './Toast';
import { ALERT_NAME, AlertIcon, alertWhy } from './Weather';

const KIND_LABEL = { quality: 'Calidad', long: 'Larga', easy: 'Suave', test: 'Test' } as const;
const SURFACE_LABEL = { street: 'Calle', treadmill: 'Cinta' } as const;

function AlertStrip({ alerts, onTreadmill, onMove, onChat }: { alerts: WeatherAlert[]; onTreadmill: () => void; onMove?: () => void; onChat: () => void }) {
  return (
    <div className="wxstrip" role="group" aria-label="Aviso de clima">
      <div className="row" style={{ gap: 6, fontWeight: 700 }}>
        {alerts.map((a) => <AlertIcon key={a} alert={a} />)}
        {alerts.map((a) => ALERT_NAME[a]).join(' · ')}
      </div>
      <div className="mut3" style={{ marginTop: 4 }}>{alertWhy(alerts)}</div>
      <div className="btns" style={{ marginTop: 8 }}>
        <button type="button" className="btn" onClick={onTreadmill}><Icon name="tread" small />Pasar a cinta</button>
        {onMove && <button type="button" className="btn" onClick={onMove}><Icon name="cal" small />Mover</button>}
        <button type="button" className="btn" onClick={onChat}><Icon name="chat" small />Charlar sobre esto</button>
      </div>
    </div>
  );
}

/** `onMove` only when there is a valid day to move to; without one, Pasar a cinta is what is left. */
export function SessionCard({ session, kicker, bestHour, alerts = [], onMove, finished }: {
  session: SessionView; kicker: string; bestHour?: TodayView['bestHour'] | null; alerts?: WeatherAlert[]; onMove?: () => void;
  finished?: NonNullable<TodayView['upcoming']>['finished'];
}) {
  const [surface, setSurface] = useState<Surface>(session.watch?.surface ?? 'street');
  const [onWatch, setOnWatch] = useState(session.watch ?? null);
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
      setOnWatch({ surface, current: true });
      toast('Listo: está en el reloj.');
    } catch (e) {
      toast(e instanceof ApiError && e.status === 503 ? 'Falta conectar Garmin.' : 'No se pudo mandar al reloj.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="card">
      {alerts.length > 0 && session.status !== 'done' && (
        <AlertStrip alerts={alerts} onTreadmill={() => setSurface('treadmill')} onMove={onMove} onChat={() => navigate(`/chat/nueva?sesion=${session.id}`)} />
      )}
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
            <span className="mut">{bestHour.tomorrow && 'Mañana '}<b style={{ color: 'var(--tx)' }}>{bestHour.time}</b> · {Math.round(bestHour.tempC)} °C{bestHour.dewC !== undefined && ` · rocío ${Math.round(bestHour.dewC)} °C`}</span>
          </div>
          {bestHour.tomorrow && <div className="mut" style={{ marginTop: 4 }}>Hoy ya no quedan buenas horas.</div>}
        </>
      )}
      {finished && session.activityId && (
        <>
          <div className="divider" />
          <div className="kicker"><Icon name="check" small />Entrenamiento terminado</div>
          <RunAnalysis activityId={session.activityId} analyzed={finished.analyzed} verdict={finished.verdict} />
        </>
      )}
      {!finished && session.status === 'done' && session.activityId && (
        <div className="btns">
          <button type="button" className="btn" aria-label="Chatear sobre esto" onClick={() => void openRunChat(session.activityId!)}><Icon name="chat" />Charlar sobre esto</button>
        </div>
      )}
      {session.status !== 'done' && (
        <div className="btns">
          {onWatch?.current && onWatch.surface === surface ? (
            <span className="tag t-green" role="status"><Icon name="check" small />En el reloj · {SURFACE_LABEL[surface]}</span>
          ) : (
            <button type="button" className="btn pri" onClick={sendToWatch} disabled={sending}>
              <Icon name="watch" />{sending ? 'Mandando…' : onWatch ? 'Volver a mandar' : 'Mandar al reloj'}
            </button>
          )}
          <button type="button" className="btn icon" aria-label="Chatear sobre esto" onClick={() => navigate(`/chat/nueva?sesion=${session.id}`)}>
            <Icon name="chat" />
          </button>
        </div>
      )}
    </div>
  );
}
