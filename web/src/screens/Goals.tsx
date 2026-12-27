import { useRef, useState } from 'react';
import { parseDuration, type GoalView } from '@panel/core';
import { api, ApiError, useApi } from '../lib/api';
import { clock, num, shortDate } from '../lib/format';
import { shake } from '../lib/shake';
import { Icon } from '../ui/Icon';
import { Rows } from '../ui/Rows';
import { Screen } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { useToast } from '../ui/Toast';

const DISTANCES = [
  { m: 5000, label: '5K' },
  { m: 10000, label: '10K' },
  { m: 21097.5, label: 'Media' },
];

export function Goals() {
  const { data, reload } = useApi<GoalView[]>('/goals');
  const [distance, setDistance] = useState(5000);
  const [time, setTime] = useState('');
  const [date, setDate] = useState('');
  const [surface, setSurface] = useState<'street' | 'treadmill'>('street');
  const [error, setError] = useState<string | null>(null);
  const timeField = useRef<HTMLInputElement>(null);
  const dateField = useRef<HTMLInputElement>(null);
  const badTime = error !== null && parseDuration(time) === null;
  const badDate = error !== null && !date;
  const toast = useToast();

  async function add() {
    const targetSec = parseDuration(time);
    if (targetSec === null || !date) {
      if (targetSec === null) shake(timeField.current);
      if (!date) shake(dateField.current);
      return setError('Poné un tiempo como 21:00 (o 2100) y una fecha.');
    }
    try {
      await api('/goals', { method: 'POST', body: JSON.stringify({ kind: 'race', distanceM: distance, targetSec, date, surface }) });
      setTime('');
      setError(null);
      reload();
      toast('Meta agregada.');
    } catch (e) {
      setError(e instanceof ApiError ? 'Revisá los datos.' : 'Sin conexión.');
    }
  }

  async function remove(g: GoalView) {
    try {
      await api(`/goals/${g.id}`, { method: 'DELETE' });
    } catch {
      return toast('No se pudo borrar. Probá de nuevo.');
    }
    reload();
    toast('Meta borrada.', async () => {
      const again = { kind: g.kind, distanceM: g.distanceM, targetSec: g.targetSec, date: g.date, surface: g.surface };
      await api('/goals', { method: 'POST', body: JSON.stringify(again) }).catch(() => toast('No se pudo recuperar la meta.'));
      reload();
    });
  }

  return (
    <Screen title="Metas de carrera" back="/ajustes">
      <div className="card list">
        {data && <Rows items={data} id={(g) => g.id}>{(g) => (
          <div className="act">
            <div className="aico"><Icon name="flag" /></div>
            <div className="ab">
              <div className="an">{g.label}</div>
              <div className="am">
                {g.date && shortDate(g.date)}
                {g.targetSec !== null && ` · ${clock(g.targetSec)}`}
                {g.vdotNeeded !== null && ` · VDOT ${num(g.vdotNeeded, 1)}`}
              </div>
            </div>
            <button type="button" className="chip icon danger" aria-label={`Borrar meta ${g.label}`} onClick={() => remove(g)}><Icon name="trash" small /></button>
          </div>
        )}</Rows>}
        {data?.length === 0 && <div className="act mut">Sin metas.</div>}
      </div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <div className="kicker"><Icon name="flag" small />Nueva meta de carrera</div>
        <Segmented kind="radio" label="Distancia" value={distance} onChange={setDistance} options={DISTANCES.map((d) => ({ value: d.m, label: d.label }))} />
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <input ref={timeField} aria-invalid={badTime} className="input" inputMode="numeric" placeholder="Tiempo (21:00)" aria-label="Tiempo objetivo" value={time} onChange={(e) => { setTime(e.target.value); setError(null); }} />
          <input ref={dateField} aria-invalid={badDate} className="input" type="date" aria-label="Fecha" value={date} onChange={(e) => { setDate(e.target.value); setError(null); }} />
        </div>
        <Segmented kind="radio" label="Dónde" value={surface} onChange={setSurface} style={{ marginTop: 10 }} options={[{ value: 'street', label: 'Calle' }, { value: 'treadmill', label: 'Cinta' }]} />
        {error && <div className="err" role="alert">{error}</div>}
        <div className="btns"><button type="submit" className="btn pri">Agregar meta</button></div>
      </form>
    </Screen>
  );
}
