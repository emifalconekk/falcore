import type { ActivityDetail, ActivityView, ChatPart } from '@panel/core';
import { useApi } from '../lib/api';
import { useRunChat } from '../lib/runChat';
import { clock, longDate, num, pace, shortDate, whole } from '../lib/format';
import { ChatParts } from '../ui/ChatParts';
import { Icon } from '../ui/Icon';
import { FeelMark, FeelSection } from '../ui/RunFeel';
import { Pending, Screen } from '../ui/Screen';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { Kv, Section, Stats } from '../ui/SheetParts';

const SHEET = 'actividad:';

/** How the activity went; the chat is a button away, and only that button creates it (#50). */
function ActivitySheetBody({ id }: { id: string }) {
  const { data, error, reload } = useApi<ActivityDetail>(`/activities/${id}`);
  const openRunChat = useRunChat();
  if (!data || data.activity.id !== id) return <Pending error={error} onRetry={reload} />;
  const a = data.activity;
  const blocks: ChatPart[] = [data.series, data.hr].filter((b) => b !== null).map((block) => ({ kind: 'block', block: block! }));
  return (
    <>
      <div className="mut">{longDate(a.date)}</div>
      {a.distanceKm !== null && <div className="big">{num(a.distanceKm, a.distanceKm % 1 ? 2 : 0)}<small>km</small></div>}
      <Stats items={[
        ['Tiempo', a.durationMin === null ? '—' : clock(a.durationMin * 60)],
        ['Ritmo', a.paceSecPerKm === null ? '—' : pace(a.paceSecPerKm)],
        ['FC media', a.avgHr === null ? '—' : `${whole(a.avgHr)} lpm`],
      ]} />
      <FeelSection feel={a.feel} rpe={a.rpe} />
      <Section title="Carga y clima">
        <Kv label="Carga de entrenamiento">{a.load === null ? '—' : whole(a.load)}</Kv>
        {a.sport === 'run' && <Kv label="Efecto aeróbico">{data.aerobicTe === null ? '—' : `${num(data.aerobicTe, 1)} de 5`}</Kv>}
        {a.sport === 'run' && data.vdot !== null && <Kv label="VDOT de esta corrida">{num(data.vdot, 1)}</Kv>}
        <Kv label="Temperatura">{data.tempC === null ? '—' : `${Math.round(data.tempC)} °C`}</Kv>
      </Section>
      {blocks.length > 0 && <div className="act-blocks"><ChatParts parts={blocks} actionPath={() => ''} /></div>}
      {a.sport === 'run' && (
        <div className="btns"><button type="button" className="btn pri" onClick={() => void openRunChat(a.id)}><Icon name="chat" small />Ir al chat</button></div>
      )}
    </>
  );
}

function Row({ a, onOpen }: { a: ActivityView; onOpen: () => void }) {
  const detail = [a.distanceKm !== null && `${num(a.distanceKm, 1)} km`, a.paceSecPerKm !== null && pace(a.paceSecPerKm), a.avgHr !== null && `${whole(a.avgHr)} lpm`].filter(Boolean).join(' · ');
  const body = (
    <>
      <div className={a.sport === 'strength' ? 'aico gym' : a.surface === 'street' ? 'aico road' : 'aico'}><Icon name={a.sport === 'strength' ? 'gym' : a.surface === 'treadmill' ? 'tread' : 'run'} /></div>
      <div className="ab">
        <div className="an-row"><div className="an">{a.name}</div>{a.threadId && <Icon name="chat" small />}<FeelMark feel={a.feel} rpe={a.rpe} /></div>
        <div className="am">{shortDate(a.date)}{detail && ` · ${detail}`}</div>
      </div>
    </>
  );
  return <button type="button" className="act linkcard rowbtn" aria-haspopup="dialog" onClick={onOpen}>{body}</button>;
}

export function Activities() {
  const { data, error, reload } = useApi<ActivityView[]>('/activities');
  const runs = data?.filter((a) => a.sport === 'run') ?? [];
  const other = data?.filter((a) => a.sport !== 'run') ?? [];
  const [sheet, openSheet, closeSheet] = useSheetParam();
  const openId = sheet?.startsWith(SHEET) ? sheet.slice(SHEET.length) : null;
  const opened = data?.find((a) => a.id === openId);
  const row = (a: ActivityView) => <Row key={a.id} a={a} onOpen={() => openSheet(SHEET + a.id)} />;
  return (
    <Screen title="Actividades" back="/progreso">
      {!data ? <Pending error={error} onRetry={reload} /> : (
        <>
          <div className="grphead"><span>Running</span><span>{runs.length}</span></div>
          <div className="card list">{runs.length ? runs.map(row) : <div className="act mut">Sin corridas.</div>}</div>
          {other.length > 0 && (
            <>
              <div className="grphead"><span>Otras</span><span>{other.length}</span></div>
              <div className="card list">{other.map(row)}</div>
            </>
          )}
        </>
      )}
      <Sheet open={openId !== null} title={opened?.name ?? 'Actividad'} onClose={closeSheet}>
        {openId && <ActivitySheetBody id={openId} />}
      </Sheet>
    </Screen>
  );
}
