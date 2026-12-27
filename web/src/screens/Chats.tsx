import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, useApi } from '../lib/api';
import { CHAT_GROUPS, chatGroup, localDay } from '../lib/chatGroups';
import { shortDate } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';
import { Rows } from '../ui/Rows';
import { SwipeRow } from '../ui/SwipeRow';
import { useToast } from '../ui/Toast';

export type ThreadSummary = { id: string; title: string; kind: 'free' | 'run' | 'week' | 'session'; updatedAt: string; pinned: boolean; preview: string | null };

const ICON = { free: 'chat', run: 'run', week: 'spark', session: 'cal' } as const;

/** Lowercase without accents, so "sueno" finds "Sueño". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// The notice offers Deshacer this long; the chat is only deleted on the server after it.
const UNDO_MS = 5000;

/**
 * Deleting asks nothing and can be undone, like the rest of the app. The chat leaves the list at once and
 * the server deletes it when the notice ends, so Deshacer brings it back with all its messages.
 */
function useUndoableDelete(reload: () => void) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const toast = useToast();
  const show = (id: string, on: boolean) => setHidden((set) => {
    const next = new Set(set);
    if (on) next.add(id); else next.delete(id);
    return next;
  });
  async function commit(id: string) {
    pending.current.delete(id);
    try {
      await api(`/threads/${id}`, { method: 'DELETE', keepalive: true });
      reload();
    } catch {
      show(id, false);
      toast('No se pudo borrar. Probá de nuevo.');
    }
  }
  const latestCommit = useRef(commit);
  useEffect(() => { latestCommit.current = commit; });
  // Leaving the screen ends the notice: what was deleted stays deleted.
  useEffect(() => {
    const timers = pending.current;
    const flush = () => { for (const [id, timer] of timers) { clearTimeout(timer); void latestCommit.current(id); } };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);
  function remove(t: ThreadSummary) {
    show(t.id, true);
    pending.current.set(t.id, setTimeout(() => void latestCommit.current(t.id), UNDO_MS));
    toast('Charla borrada.', () => {
      clearTimeout(pending.current.get(t.id));
      pending.current.delete(t.id);
      show(t.id, false);
    });
  }
  return { hidden, remove };
}

export function Chats() {
  const { data, error, reload } = useApi<ThreadSummary[]>('/threads');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const toast = useToast();

  async function pin(t: ThreadSummary) {
    try {
      await api(`/threads/${t.id}/pin`, { method: 'PUT', body: JSON.stringify({ pinned: !t.pinned }) });
      reload();
    } catch {
      toast('No se pudo fijar. Probá de nuevo.');
    }
  }
  const { hidden, remove } = useUndoableDelete(reload);

  const shown = (data ?? []).filter((t) => !hidden.has(t.id) && plain(t.title).includes(plain(query.trim())));
  const groups = CHAT_GROUPS.map((g) => [g, shown.filter((t) => chatGroup(t.updatedAt, t.pinned) === g)] as const).filter(([, list]) => list.length);
  const pinnedIds = shown.filter((t) => t.pinned).map((t) => t.id).join();
  const stopSearching = () => { setSearching(false); setQuery(''); };
  // Like the iOS search bar: the field takes the buttons' place, with Cancelar on its right.
  const action = searching ? (
    <div className="chat-searchbar">
      <input className="input chat-search" type="search" autoFocus placeholder="Buscar" aria-label="Buscar charlas" value={query} onChange={(e) => setQuery(e.target.value)} />
      <button type="button" className="link-btn" onClick={stopSearching}>Cancelar</button>
    </div>
  ) : (
    <div className="row" style={{ gap: 6 }}>
      <button type="button" className="chip icon" aria-label="Buscar" onClick={() => setSearching(true)}><Icon name="search" small /></button>
      <Link to="/chat/nueva" className="chip" aria-label="Nueva charla"><Icon name="edit" small />Nueva</Link>
    </div>
  );
  return (
    <Screen title="Charlas" action={action}>
      {!data ? <Pending error={error} onRetry={reload} /> : data.length === 0 ? (
        <Empty>Todavía no hay charlas. Cada corrida nueva trae su análisis acá.</Empty>
      ) : shown.length === 0 ? (
        <Empty>Ninguna charla con ese título.</Empty>
      ) : (
        // A new search or a pin is a new list: it shows at once, so no row slides away from under the finger.
        <Rows key={`${query}\n${pinnedIds}`} items={groups} id={([group]) => group}>{([group, list]) => (
          <section>
            <h3 className="chat-group">{group}</h3>
            <div className="card list chat-list">
              <Rows items={list} id={(t) => t.id}>{(t) => (
                <SwipeRow pinned={t.pinned} label={t.title} onPin={() => void pin(t)} onDelete={() => remove(t)}>
                  <Link to={`/chat/${t.id}`} className="act linkcard">
                    <div className="aico"><Icon name={t.pinned ? 'pin' : ICON[t.kind]} /></div>
                    <div className="ab"><div className="an">{t.title}</div><div className="am">{shortDate(localDay(new Date(t.updatedAt)))}{t.preview && ` · ${t.preview}`}</div></div>
                    <Icon name="chev" small />
                  </Link>
                </SwipeRow>
              )}</Rows>
            </div>
          </section>
        )}</Rows>
      )}
    </Screen>
  );
}
