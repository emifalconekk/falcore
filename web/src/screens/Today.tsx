import { useLayoutEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { type TodayCard, type TodayView } from '@panel/core';
import { api, useApi } from '../lib/api';
import { useOffline } from '../lib/connection';
import { longDate, sinceText } from '../lib/format';
import { CARDS, useTodayCards } from '../lib/todayCards';
import { Icon } from '../ui/Icon';
import { ReorderGrid } from '../ui/ReorderGrid';
import { Pending, Screen } from '../ui/Screen';
import { MoveSheet } from '../ui/MoveSheet';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { useToast } from '../ui/Toast';
import { AddCards } from './AddCards';
import { MOVE_SHEET, TodayCardView } from './TodayCards';
import { TODAY_DETAILS } from './TodayDetails';

function SyncChip({ lastAt, onSynced }: { lastAt: string | null; onSynced: () => void }) {
  const [busy, setBusy] = useState(false);
  const offline = useOffline();
  const toast = useToast();
  const fresh = lastAt !== null && Date.now() - Date.parse(lastAt) < 2 * 3_600_000;
  async function sync() {
    setBusy(true);
    try {
      const report = await api<{ garmin?: unknown }>('/sync', { method: 'POST' });
      onSynced();
      // The sync answers 200 even when a source failed; that source then carries its error as text.
      toast(typeof report.garmin === 'string' ? 'Garmin no se pudo sincronizar. Probá de nuevo en un rato.' : 'Datos de Garmin al día.');
    } catch {
      toast('No se pudo sincronizar. Probá de nuevo en un rato.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="chip" onClick={sync} disabled={busy || offline} aria-busy={busy} aria-label={`Sincronizar Garmin, último hace ${sinceText(lastAt)}`}>
      <span className="dot" style={fresh ? undefined : { background: 'var(--orange)', boxShadow: 'none' }} />
      Garmin · {busy ? 'sincronizando' : sinceText(lastAt)}
      <Icon name="sync" small style={busy ? { animation: 'spin 1s linear infinite' } : undefined} />
    </button>
  );
}

export function Today() {
  const { data, error, reload } = useApi<TodayView>('/today');
  const [detail, openDetail, closeDetail] = useSheetParam();
  const [mode, setMode, leaveMode] = useSheetParam('modo');
  const navigate = useNavigate();
  const [cards, setCards] = useTodayCards();
  const editing = mode === 'editar';
  const startEditing = () => { if (!editing) setMode('editar'); };

  // Escape leaves editing, unless a sheet on top takes it first. A layout effect, so the key works as soon as Listo shows.
  useLayoutEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) leaveMode(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [editing, leaveMode]);

  const actions = editing ? (
    <button type="button" className="chip primary" onClick={leaveMode}>Listo</button>
  ) : (
    <div className="row" style={{ gap: 4 }}>
      {data && <SyncChip lastAt={data.sync.lastAt} onSynced={reload} />}
      <Link to="/ajustes" className="chip icon" aria-label="Ajustes"><Icon name="gear" /></Link>
    </div>
  );

  if (!data) {
    return (
      <Screen title="Hoy" action={actions}>
        <Pending error={error} onRetry={reload} />
      </Screen>
    );
  }

  const shown = detail && detail in TODAY_DETAILS ? TODAY_DETAILS[detail]! : null;
  function add(card: TodayCard) {
    setCards([...cards, card]);
    closeDetail();
  }
  return (
    <Screen title="Hoy" kicker={editing ? 'Arrastrá para ordenar' : longDate(data.date)} action={actions}>
      {!editing && !data.sync.hasToday && <div className="card mut">Todavía no llegaron los datos de hoy de Garmin.</div>}
      {!editing && data.weeklySummary && (
        <button type="button" className="card focus tap"
          onClick={() => navigate(data.weeklySummary!.threadId ? `/chat/${data.weeklySummary!.threadId}` : `/chat/semana/${data.weeklySummary!.weekStart}`)}>
          <div className="kicker"><Icon name="spark" small />Resumen de la semana<span className="end">Ver resumen<Icon name="chev" small /></span></div>
          <div className="mut">Cumplimiento, rachas, cómo venís y una cosa a cuidar. Podés charlarlo.</div>
        </button>
      )}
      {cards.length === 0 && <div className="card mut">Hoy está vacío. Tocá Agregar tarjeta para elegir qué ver.</div>}
      <ReorderGrid items={cards} editing={editing} label="Tarjetas de Hoy"
        name={(c) => CARDS[c].name} isWide={(c) => CARDS[c].wide}
        render={(c) => <TodayCardView card={c} data={data} open={openDetail} />}
        onReorder={setCards} onRemove={(c) => setCards(cards.filter((x) => x !== c))} onStartEditing={startEditing} />
      <div className="edit-open">
        {editing
          ? <button type="button" className="btn" aria-haspopup="dialog" onClick={() => openDetail('agregar')}><Icon name="plus" small />Agregar tarjeta</button>
          : <button type="button" className="chip" onClick={startEditing}><Icon name="edit" small />Editar Hoy</button>}
      </div>
      <Sheet open={shown !== null} title={shown?.title(data) ?? ''} onClose={closeDetail}>
        {shown?.render(data)}
        <div className="btns">
          <button type="button" className="btn" onClick={() => navigate(`/chat/nueva?pedido=${detail}`)}><Icon name="chat" small />Chatear sobre esto</button>
        </div>
      </Sheet>
      {data.upcoming && (
        <MoveSheet open={detail === MOVE_SHEET} sessionId={data.upcoming.session.id} from={data.upcoming.session.date} options={data.upcoming.moveOptions}
          onClose={closeDetail} onMoved={() => { closeDetail(); reload(); }} />
      )}
      <Sheet open={detail === 'agregar'} title="Agregar a Hoy" onClose={closeDetail}>
        <AddCards shown={cards} onAdd={add} />
      </Sheet>
    </Screen>
  );
}
