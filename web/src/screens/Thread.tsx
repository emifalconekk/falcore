import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import type { ChatPart, CoachStatus } from '@panel/core';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, ApiError, useApi } from '../lib/api';
import { useOffline } from '../lib/connection';
import { useKeyboard } from '../lib/keyboard';
import { ChatNotes, ChatParts } from '../ui/ChatParts';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';

/** The box grows with the text up to five lines, then scrolls. */
function grow(box: HTMLTextAreaElement) {
  box.style.height = 'auto';
  box.style.height = `${Math.min(box.scrollHeight, 124)}px`;
}

type Message = { id: number; role: 'user' | 'assistant'; text: string; parts?: ChatPart[]; at: string };
type ThreadData = { id: string; title: string; messages: Message[]; coach?: CoachStatus };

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
  const draft = !week && !params.get('sesion') && !params.get('pedido');
  useEffect(() => {
    if (draft || started.current) return;
    started.current = true;
    const body = week ? { kind: 'week', weekStart: week } : { kind: params.get('sesion') ? 'session' : 'free', sessionId: params.get('sesion'), request: params.get('pedido') };
    api<{ id: string }>('/threads', { method: 'POST', body: JSON.stringify(body) })
      .then(({ id }) => navigate(`/chat/${id}`, { replace: true }))
      .catch((e: unknown) => setError(openFailure(e)));
  }, [draft, navigate, params, week]);
  // A free chat is created with its first message, so opening one and leaving creates nothing.
  if (draft) return <Thread unsaved />;
  return <Screen title="Charla" back="/chat"><Empty>{error ?? 'Abriendo…'}</Empty></Screen>;
}

/** Banners for when the coach answers with the cheap model, not until next month, or not at all. */
function CoachBanner({ coach }: { coach: CoachStatus }) {
  const on = coach.resetsOn ? `${Number(coach.resetsOn.slice(8))}/${Number(coach.resetsOn.slice(5, 7))}` : '';
  if (coach.state === 'cheap') return <div className="banner warn" role="status"><span>Llegaste a <b>4 USD</b> este mes. El chat sigue con el modelo barato hasta el {on}.</span></div>;
  if (coach.state === 'capped') return <div className="banner err" role="alert"><span>Llegaste al tope de <b>5 USD</b> este mes. El coach vuelve el {on}. Tus datos y gráficas siguen funcionando.</span></div>;
  if (coach.state === 'offline') return <div className="banner err" role="alert"><span>El coach no está conectado: falta la clave de la IA en el servidor.</span></div>;
  return null;
}

const partsOf = (m: Message): ChatPart[] => m.parts ?? [{ kind: 'text', text: m.text }];

const NEW_CHAT = 'Charla nueva';

/** Starters for an empty chat, by time of day and weekday: the night before is about tomorrow, Sunday about the week. */
export function suggestionsFor(now: Date): string[] {
  const evening = now.getHours() >= 18;
  return [
    '¿Cómo dormí?',
    evening ? '¿A qué hora corro mañana?' : '¿A qué hora corro hoy?',
    now.getDay() === 0 ? '¿Cómo me fue la semana?' : '¿Cómo viene mi VDOT?',
    '¿Estoy cargando de más?',
  ];
}

const DRAFT: ThreadData = { id: '', title: NEW_CHAT, messages: [], coach: { state: 'ok', resetsOn: null } };

/** `unsaved`: a new free chat that does not exist yet; its first message creates it. */
export function Thread({ unsaved = false }: { unsaved?: boolean }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const loaded = useApi<ThreadData>(unsaved ? null : `/threads/${id}`);
  const { error, reload } = loaded;
  const data = unsaved ? DRAFT : loaded.data;
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState<{ text: string; after: number; delivered: boolean } | null>(null);
  const [unsent, setUnsent] = useState<{ text: string; why: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const keyboard = useKeyboard();
  const offline = useOffline();
  const count = data?.messages.length ?? 0;
  const empty = data !== null && count === 0;
  // The bubble and the spinner stay until the answer is here to take their place, or could not be loaded.
  const answered = sending !== null && sending.delivered && loaded.settled;
  const arriving = answered && count > sending.after ? count - 1 : null;
  const pending = sending && !answered ? sending.text : null;
  const coach = data?.coach ?? { state: 'ok', resetsOn: null };
  const silent = offline || coach.state === 'capped' || coach.state === 'offline';

  // On every change of the text, so sending it takes the box back to one line.
  useLayoutEffect(() => grow(box.current!), [draft]);

  // An empty chat is waiting for the question.
  useEffect(() => {
    if (empty) box.current?.focus({ preventScroll: true });
  }, [empty]);

  useEffect(() => {
    log.current!.scrollTop = log.current!.scrollHeight;
  }, [data, pending, keyboard]);

  /** When iOS focuses the box itself, it moves the whole page to show it and can leave it there; focused from here, it stays put. */
  function focusInPlace(event: MouseEvent<HTMLTextAreaElement>) {
    // With the cursor already in the text, the tap is to move it.
    if (document.activeElement === event.currentTarget && (keyboard || draft)) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
  }

  /** A message that did not arrive stays in its place, ready to resend. */
  async function send(text: string) {
    if (!text || pending) return;
    if (unsaved) return startWith(text);
    setSending({ text, after: count, delivered: false });
    setUnsent(null);
    try {
      await api(`/threads/${id}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
      setSending((s) => s && { ...s, delivered: true });
      reload();
    } catch (e) {
      setSending(null);
      setUnsent({ text, why: e instanceof ApiError && e.status === 503 ? 'La IA no está conectada' : 'No llegó' });
    }
  }

  /** The draft becomes a chat now; its page sends the first message. */
  async function startWith(text: string) {
    try {
      const { id: created } = await api<{ id: string }>('/threads', { method: 'POST', body: JSON.stringify({ kind: 'free' }) });
      navigate(`/chat/${created}`, { replace: true, state: { first: text } });
    } catch (e) {
      setUnsent({ text, why: e instanceof ApiError && e.status === 503 ? 'La IA no está conectada' : 'No llegó' });
    }
  }

  const first = (location.state as { first?: string } | null)?.first;
  const sentFirst = useRef(false);
  useEffect(() => {
    if (unsaved || !first || sentFirst.current) return;
    sentFirst.current = true;
    // The browser keeps it with the page: loading the page again would send it again.
    window.history.replaceState({ ...window.history.state, usr: null }, '');
    void send(first);
  });

  function submit() {
    const text = draft.trim();
    if (!text || pending) return;
    setDraft('');
    void send(text);
  }

  const placeholder = offline ? 'Sin conexión' : pending ? 'Esperá la respuesta' : coach.state === 'capped' && coach.resetsOn ? `El coach vuelve el ${Number(coach.resetsOn.slice(8))}/${Number(coach.resetsOn.slice(5, 7))}` : 'Escribí';
  return (
    <Screen title={data?.title ?? 'Charla'} back="/chat" pinned>
      <div ref={log} className="chatlog">
        {!data && <Pending error={error} onRetry={reload} />}
        {data && <CoachBanner coach={coach} />}
        {data?.messages.map((m, i) => (m.role === 'user' ? (
          <div key={m.id} className="bub me" style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
        ) : (
          <Fragment key={m.id}>
            <div className={i === arriving ? 'bub bot rich arrives' : 'bub bot rich'}><ChatParts parts={partsOf(m)} actionPath={(i) => `/threads/${id}/messages/${m.id}/actions/${i}`} /></div>
            <ChatNotes parts={partsOf(m)} />
          </Fragment>
        )))}
        {pending && (
          <>
            <div className="bub me arrives" style={{ whiteSpace: 'pre-wrap' }}>{pending}</div>
            <div className="bub bot typing arrives" role="status" aria-label="El coach está escribiendo"><Spinner /></div>
          </>
        )}
        {unsent && (
          <>
            <div className="bub me unsent" style={{ whiteSpace: 'pre-wrap' }}>{unsent.text}</div>
            <div className="retry" role="alert"><span>{unsent.why}</span> · <button type="button" onClick={() => void send(unsent.text)}>Reintentar</button></div>
          </>
        )}
        {data?.messages.length === 0 && !pending && !unsent && data.title !== NEW_CHAT && (
          <div className="mut" style={{ margin: '24px 0' }}>Preguntale lo que quieras sobre esto: ya sabe de qué se habla.</div>
        )}
        {data?.messages.length === 0 && !pending && !unsent && data.title === NEW_CHAT && (
          <div className="suggest" aria-label="Preguntas sugeridas">
            {suggestionsFor(new Date()).map((q) => <button key={q} type="button" className="chip" disabled={silent} onClick={() => void send(q)}>{q}</button>)}
          </div>
        )}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="composer-pill">
        <textarea ref={box} rows={1} onMouseDown={focusInPlace} value={draft} disabled={Boolean(pending) || silent} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} aria-label="Mensaje" />
        <button type="submit" className="btn icon pri" aria-label="Enviar" disabled={!draft.trim() || Boolean(pending) || silent}><Icon name="send" /></button>
        </div>
      </form>
    </Screen>
  );
}

/** iOS-style activity indicator: eight spokes, each fainter than the one before. */
function Spinner() {
  return (
    <svg className="spinner" viewBox="0 0 24 24" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <line key={i} x1="12" y1="2.5" x2="12" y2="7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity={1 - i * 0.11} transform={`rotate(${-i * 45} 12 12)`} />
      ))}
    </svg>
  );
}
