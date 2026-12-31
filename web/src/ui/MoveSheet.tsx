import { api, ApiError } from '../lib/api';
import { longDate } from '../lib/format';
import { Sheet } from './Sheet';
import { useToast } from './Toast';

/** Moves a run only to the days the plan's rules and the forecast allow, with undo. */
export function MoveSheet({ open, sessionId, from, options, onClose, onMoved }: {
  open: boolean; sessionId: string; from: string; options: string[]; onClose: () => void; onMoved: (date: string) => void;
}) {
  const toast = useToast();
  const putDate = (date: string) => api(`/plan/sessions/${sessionId}/date`, { method: 'PUT', body: JSON.stringify({ date }) });

  async function move(target: string) {
    try {
      await putDate(target);
      onMoved(target);
      toast(`Movida al ${longDate(target).toLowerCase()}.`, async () => {
        await putDate(from).catch(() => undefined);
        onMoved(from);
      });
    } catch (e) {
      const reason = e instanceof ApiError && typeof (e.body as { reason?: string })?.reason === 'string' ? (e.body as { reason: string }).reason : 'No se pudo mover.';
      toast(reason);
    }
  }

  return (
    <Sheet open={open} title="Mover a otro día" onClose={onClose}>
      <div className="mut" style={{ marginBottom: 16 }}>Solo los días de esta semana que respetan el plan y no tienen aviso de clima.</div>
      <div className="day-options">
        {options.map((date) => (
          <button type="button" key={date} className="btn" onClick={() => move(date)} aria-label={`Mover al ${longDate(date).toLowerCase()}`}>{longDate(date)}</button>
        ))}
      </div>
    </Sheet>
  );
}
