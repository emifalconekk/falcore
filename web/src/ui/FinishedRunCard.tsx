import { KIND_LABEL } from '@panel/core';
import type { SessionView, TodayView } from '@panel/core';
import { clock, num, pace, whole } from '../lib/format';
import { useRunChat } from '../lib/runChat';
import { RunAnalysis } from './RunAnalysis';
import { Stats } from './SheetParts';

/** Today's run once synced: its numbers, then Analizar with a note, or the verdict once analyzed (mock A1 and A2 of #50). */
export function FinishedRunCard({ session, run }: { session: SessionView & { activityId: string }; run: NonNullable<NonNullable<TodayView['upcoming']>['finished']> }) {
  const openRunChat = useRunChat();
  return (
    <div className="card">
      <div className="over">
        {run.analyzed ? session.title : 'Entrenamiento terminado'}
        <span className={run.analyzed ? 'tag t-green' : 'tag'}>{run.analyzed ? 'Hecha' : KIND_LABEL[session.kind]}</span>
      </div>
      <div className="big num">{num(run.km, 1)}<small>km</small></div>
      <Stats items={[
        ...(run.paceSecPerKm === null ? [] : [['Ritmo', pace(run.paceSecPerKm)] as [string, string]]),
        ['FC media', run.avgHr === null ? '—' : `${whole(run.avgHr)} lpm`],
        ['Tiempo', clock(run.durationSec)],
      ]} />
      <div style={{ marginTop: 16 }}>
        {run.analyzed ? (
          <>
            {run.verdict && <div className="mut" style={{ marginBottom: 6 }}>{run.verdict}</div>}
            <button type="button" className="link-btn" onClick={() => void openRunChat(session.activityId)}>Ver análisis ›</button>
          </>
        ) : <RunAnalysis activityId={session.activityId} analyzed={false} verdict={null} />}
      </div>
    </div>
  );
}
