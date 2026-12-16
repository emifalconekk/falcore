import { Link } from 'react-router';
import type { ActivityView } from '@panel/core';
import { useApi } from '../lib/api';
import { useRunChat } from '../lib/runChat';
import { num, pace, shortDate, whole } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Pending, Screen } from '../ui/Screen';

function Row({ a }: { a: ActivityView }) {
  const openRunChat = useRunChat();
  const detail = [a.distanceKm !== null && `${num(a.distanceKm, 1)} km`, a.paceSecPerKm !== null && pace(a.paceSecPerKm), a.avgHr !== null && `${whole(a.avgHr)} lpm`].filter(Boolean).join(' · ');
  const body = (
    <>
      <div className={a.sport === 'strength' ? 'aico gym' : a.surface === 'street' ? 'aico road' : 'aico'}><Icon name={a.sport === 'strength' ? 'gym' : a.surface === 'treadmill' ? 'tread' : 'run'} /></div>
      <div className="ab"><div className="an">{a.name}</div><div className="am">{shortDate(a.date)}{detail && ` · ${detail}`}</div></div>
      {a.threadId && <Icon name="chat" small />}
    </>
  );
  if (a.threadId) return <Link className="act linkcard" to={`/chat/${a.threadId}`}>{body}</Link>;
  // Every run has its chat: tapping one without it opens it.
  if (a.sport === 'run') return <button type="button" className="act linkcard rowbtn" onClick={() => void openRunChat(a.id)}>{body}</button>;
  return <div className="act">{body}</div>;
}

export function Activities() {
  const { data, error, reload } = useApi<ActivityView[]>('/activities');
  const runs = data?.filter((a) => a.sport === 'run') ?? [];
  const other = data?.filter((a) => a.sport !== 'run') ?? [];
  return (
    <Screen title="Actividades" back="/progreso">
      {!data ? <Pending error={error} onRetry={reload} /> : (
        <>
          <div className="grphead"><span>Running</span><span>{runs.length}</span></div>
          <div className="card list">{runs.length ? runs.map((a) => <Row key={a.id} a={a} />) : <div className="act mut">Sin corridas.</div>}</div>
          {other.length > 0 && (
            <>
              <div className="grphead"><span>Otras</span><span>{other.length}</span></div>
              <div className="card list">{other.map((a) => <Row key={a.id} a={a} />)}</div>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
