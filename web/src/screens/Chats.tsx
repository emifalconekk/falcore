import { useState } from 'react';
import { Link } from 'react-router';
import { api, useApi } from '../lib/api';
import { CHAT_GROUPS, chatGroup } from '../lib/chatGroups';
import { shortDate } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';
import { SwipeRow } from '../ui/SwipeRow';
import { useToast } from '../ui/Toast';

export type ThreadSummary = { id: string; title: string; kind: 'free' | 'run' | 'week' | 'session'; updatedAt: string; pinned: boolean; preview: string | null };

const ICON = { free: 'chat', run: 'run', week: 'spark', session: 'cal' } as const;

/** Lowercase without accents, so "sueno" finds "Sueño". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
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
  async function remove(t: ThreadSummary) {
    if (!window.confirm(`¿Borrar la charla "${t.title}"? No se puede deshacer.`)) return;
    try {
      await api(`/threads/${t.id}`, { method: 'DELETE' });
      reload();
    } catch {
      toast('No se pudo borrar. Probá de nuevo.');
    }
  }

  const shown = (data ?? []).filter((t) => plain(t.title).includes(plain(query.trim())));
  const groups = CHAT_GROUPS.map((g) => [g, shown.filter((t) => chatGroup(t.updatedAt, t.pinned) === g)] as const).filter(([, list]) => list.length);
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
      ) : groups.map(([group, list]) => (
        <section key={group}>
          <h3 className="chat-group">{group}</h3>
          <div className="card list chat-list">
            {list.map((t) => (
              <SwipeRow key={t.id} pinned={t.pinned} label={t.title} onPin={() => void pin(t)} onDelete={() => void remove(t)}>
                <Link to={`/chat/${t.id}`} className="act linkcard">
                  <div className="aico"><Icon name={t.pinned ? 'pin' : ICON[t.kind]} /></div>
                  <div className="ab"><div className="an">{t.title}</div><div className="am">{shortDate(t.updatedAt.slice(0, 10))}{t.preview && ` · ${t.preview}`}</div></div>
                  <Icon name="chev" small />
                </Link>
              </SwipeRow>
            ))}
          </div>
        </section>
      ))}
    </Screen>
  );
}
