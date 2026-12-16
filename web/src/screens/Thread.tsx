import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { api, ApiError, useApi } from '../lib/api';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';

/** The box grows with the text up to five lines, then scrolls. */
function grow(box: HTMLTextAreaElement) {
  box.style.height = 'auto';
  box.style.height = `${Math.min(box.scrollHeight, 124)}px`;
}

type Message = { id: number; role: 'user' | 'assistant'; text: string; at: string };
type ThreadData = { id: string; title: string; messages: Message[] };

function openFailure(e: unknown): string {
  if (!(e instanceof ApiError)) return 'Sin conexión: no se pudo abrir la charla.';
  if (e.status === 503) return 'La IA todavía no está conectada.';
  return 'El servidor falló al abrir la charla. Probá de nuevo en un rato.';
}

/** Opens a new thread (free, about a planned session, a request, or a week) and replaces the URL with it. */
export function NewThread() {
  const navigate = useNavigate();
  const { week } = useParams();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const body = week ? { kind: 'week', weekStart: week } : { kind: params.get('sesion') ? 'session' : 'free', sessionId: params.get('sesion'), request: params.get('pedido') };
    api<{ id: string }>('/threads', { method: 'POST', body: JSON.stringify(body) })
      .then(({ id }) => navigate(`/chat/${id}`, { replace: true }))
      .catch((e: unknown) => setError(openFailure(e)));
  }, [navigate, params, week]);
  return <Screen title="Charla" back="/chat"><Empty>{error ?? 'Abriendo…'}</Empty></Screen>;
}

export function Thread() {
  const { id } = useParams();
  const { data, error, reload } = useApi<ThreadData>(`/threads/${id}`);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const empty = data?.messages.length === 0;

  // An empty chat is waiting for the question.
  useEffect(() => {
    if (empty) box.current?.focus();
  }, [empty]);

  // Braces matter: newer browsers return a promise from scrollIntoView, and React would call it as cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [data, pending]);

  async function send() {
    const text = draft.trim();
    if (!text || pending) return;
    setDraft('');
    setPending(text);
    setFailed(null);
    try {
      await api(`/threads/${id}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
      reload();
    } catch (e) {
      setFailed(e instanceof ApiError && e.status === 503 ? 'La IA todavía no está conectada.' : 'No llegó. Probá de nuevo.');
      setDraft(text);
    } finally {
      setPending(null);
    }
  }

  return (
    <Screen title={data?.title ?? 'Charla'} back="/chat">
      {!data && <Pending error={error} onRetry={reload} />}
      <div className="chatlog">
        {data?.messages.map((m) => (
          <div key={m.id} className={m.role === 'user' ? 'bub me' : 'bub bot'} style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
        ))}
        {pending && (
          <>
            <div className="bub me">{pending}</div>
            <div className="bub bot typing" role="status" aria-label="El coach está escribiendo"><i /><i /><i /></div>
          </>
        )}
        {data?.messages.length === 0 && !pending && data.title !== 'Charla nueva' && (
          <div className="mut" style={{ textAlign: 'center', margin: '24px 12px' }}>Preguntale lo que quieras sobre esto: ya sabe de qué se habla.</div>
        )}
        {failed && <div className="err" role="alert">{failed}</div>}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea ref={box} rows={1} value={draft} onChange={(e) => { setDraft(e.target.value); grow(e.currentTarget); }} placeholder="Escribí o dictá" aria-label="Mensaje" />
        <button type="submit" className="btn icon pri" aria-label="Enviar" disabled={!draft.trim() || Boolean(pending)}><Icon name="send" /></button>
      </form>
    </Screen>
  );
}
