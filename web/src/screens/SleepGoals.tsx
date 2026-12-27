import { useRef, useState } from 'react';
import { SLEEP_GOAL_KINDS, type SleepGoal, type SleepGoalKind } from '@panel/core';
import { api, useApi } from '../lib/api';
import { shake } from '../lib/shake';
import { parseTarget, SLEEP_GOALS } from '../lib/sleepGoals';
import { Icon } from '../ui/Icon';
import { Screen } from '../ui/Screen';
import { useToast } from '../ui/Toast';

function GoalForm({ kind, initial, onDone }: { kind: SleepGoalKind; initial: string; onDone: (saved: boolean) => void }) {
  const meta = SLEEP_GOALS[kind];
  const [typed, setTyped] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  function reject(why: string) {
    setError(why);
    shake(field.current);
  }
  async function save() {
    const target = parseTarget(kind, typed);
    if (target === null) return reject(`Poné algo como ${meta.example}.`);
    try {
      await api(`/sleep-goals/${kind}`, { method: 'PUT', body: JSON.stringify({ target }) });
      onDone(true);
    } catch {
      reject('Revisá el valor.');
    }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <input ref={field} aria-invalid={error !== null} className="input" type={meta.time ? 'time' : 'text'} inputMode={meta.time ? undefined : 'decimal'} autoFocus aria-label={meta.field}
          placeholder={meta.example} value={typed} onChange={(e) => { setTyped(e.target.value); setError(null); }} />
        <button type="submit" className="btn icon" aria-label="Guardar"><Icon name="check" /></button>
        <button type="button" className="chip icon" aria-label="Cancelar" onClick={() => onDone(false)}><Icon name="close" small /></button>
      </div>
      {error && <div className="err" role="alert">{error}</div>}
    </form>
  );
}

function GoalRow({ kind, goal, reload }: { kind: SleepGoalKind; goal: SleepGoal | undefined; reload: () => void }) {
  const meta = SLEEP_GOALS[kind];
  const [editing, setEditing] = useState(false);
  const toast = useToast();
  async function remove(g: SleepGoal) {
    try {
      await api(`/sleep-goals/${kind}`, { method: 'DELETE' });
    } catch {
      return toast('No se pudo borrar. Probá de nuevo.');
    }
    reload();
    toast('Meta borrada.', async () => {
      await api(`/sleep-goals/${kind}`, { method: 'PUT', body: JSON.stringify({ target: g.target }) }).catch(() => toast('No se pudo recuperar la meta.'));
      reload();
    });
  }
  return (
    <div className="act" style={{ display: 'block' }}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <div className="ab">
          <div className="an">{meta.name}</div>
          <div className="am">{goal ? meta.text(goal.target) : 'Sin meta'}</div>
        </div>
        {!editing && (goal ? (
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="chip icon" aria-label={`Cambiar: ${meta.name}`} onClick={() => setEditing(true)}><Icon name="edit" small /></button>
            <button type="button" className="chip icon danger" aria-label={`Borrar meta: ${meta.name}`} onClick={() => remove(goal)}><Icon name="trash" small /></button>
          </div>
        ) : <button type="button" className="chip icon" aria-label={`Poner meta: ${meta.name}`} onClick={() => setEditing(true)}><Icon name="plus" small /></button>)}
      </div>
      {editing && <GoalForm kind={kind} initial={goal ? String(goal.target).replace('.', ',') : ''} onDone={(saved) => { setEditing(false); if (saved) reload(); }} />}
    </div>
  );
}

export function SleepGoals() {
  const { data, reload } = useApi<SleepGoal[]>('/sleep-goals');
  return (
    <Screen title="Metas de sueño" back="/ajustes">
      <div className="card list">
        {SLEEP_GOAL_KINDS.map((kind) => <GoalRow key={kind} kind={kind} goal={data?.find((g) => g.kind === kind)} reload={reload} />)}
      </div>
      <div className="mut3" style={{ margin: '0 4px 16px' }}>El avance de cada una se ve en la pestaña Sueño.</div>
    </Screen>
  );
}
