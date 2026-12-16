import type { SessionView, TodayView } from '@panel/core';
import { clock, num, pace, whole } from '../lib/format';
import { useRunChat } from '../lib/runChat';
import { Icon } from './Icon';
import { RunAnalysis } from './RunAnalysis';
import { Stats } from './SheetParts';

const KIND_LABEL = { quality: 'Calidad', long: 'Larga', easy: 'Suave', test: 'Test' } as const;

/** Today's run once synced: its numbers, then Analizar with a note, or the verdict once analyzed (mock A1 and A2 of #50). */
export function FinishedRunCard({ session, run }: { session: SessionView & { activityId: string }; run: NonNullable<NonNullable<TodayView['upcoming']>['finished']> }) {
  const openRunChat = useRunChat();
  return (
    <div className="card">
      <div className="kicker">
        <Icon name="run" small />{run.analyzed ? session.title : 'Entrenamiento terminado'}
        <span className={`tag ${run.analyzed ? 't-green' : 't-blue'}`} style={{ marginLeft: 'auto' }}>{run.analyzed ? 'Hecha' : KIND_LABEL[session.kind]}</span>
      </div>
      <div className="big num">{num(run.km, 1)}<small>km</small></div>
      <Stats items={[['Ritmo', run.paceSecPerKm ? pace(run.paceSecPerKm) : '—'], ['FC media', run.avgHr === null ? '—' : whole(run.avgHr)], ['Tiempo', clock(run.durationSec)]]} />
      <div style={{ marginTop: 12 }}>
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
