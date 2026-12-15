import { Link } from 'react-router';
import { useApi } from '../lib/api';
import { shortDate } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Empty, Pending, Screen } from '../ui/Screen';

export type ThreadSummary = { id: string; title: string; kind: 'free' | 'run' | 'week' | 'session'; updatedAt: string; preview: string | null };

const ICON = { free: 'chat', run: 'run', week: 'spark', session: 'cal' } as const;

export function Chats() {
  const { data, error, reload } = useApi<ThreadSummary[]>('/threads');
  const action = <Link to="/chat/nueva" className="chip" aria-label="Nueva charla"><Icon name="edit" small />Nueva</Link>;
  return (
    <Screen title="Charlas" action={action}>
      {!data ? <Pending error={error} onRetry={reload} /> : data.length === 0 ? (
        <Empty>Todavía no hay charlas. Cada corrida nueva trae su análisis acá.</Empty>
      ) : (
        <div className="card list">
          {data.map((t) => (
            <Link key={t.id} to={`/chat/${t.id}`} className="act linkcard">
              <div className="aico"><Icon name={ICON[t.kind]} /></div>
              <div className="ab"><div className="an">{t.title}</div><div className="am">{shortDate(t.updatedAt.slice(0, 10))}{t.preview && ` · ${t.preview}`}</div></div>
              <Icon name="chev" small />
            </Link>
          ))}
        </div>
      )}
    </Screen>
  );
}
