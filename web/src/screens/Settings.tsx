import { useState } from 'react';
import { Link } from 'react-router';
import type { GoalView, MemoryItem } from '@panel/core';
import { api, useApi } from '../lib/api';
import { num, shortDate } from '../lib/format';
import { Icon } from '../ui/Icon';
import { Screen } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { useToast } from '../ui/Toast';

type SettingsData = { caloriePhase: 'maintain' | 'cut' | 'bulk'; aiUsdThisMonth: number; aiConfigured: boolean };
const PHASES = [
  { id: 'cut', label: 'Bajar' },
  { id: 'maintain', label: 'Mantener' },
  { id: 'bulk', label: 'Volumen' },
] as const;
const SAVE_FAILED = 'No se pudo guardar. Probá de nuevo.';

function CaloriePhase({ value, onChange }: { value: SettingsData['caloriePhase']; onChange: () => void }) {
  const toast = useToast();
  async function set(phase: SettingsData['caloriePhase']) {
    try {
      await api('/settings/calorie-phase', { method: 'PUT', body: JSON.stringify({ phase }) });
      onChange();
      toast('Fase guardada.');
    } catch {
      toast(SAVE_FAILED);
    }
  }
  return (
    <div className="card">
      <div className="kicker"><Icon name="flame" small />Fase de calorías</div>
      <Segmented kind="radio" label="Fase de calorías" value={value} onChange={set} options={PHASES.map((p) => ({ value: p.id, label: p.label }))} />
      <div className="mut3" style={{ marginTop: 8 }}>Mantener usa tu promedio de 28 días; bajar suma 300 de gasto; volumen no pone meta.</div>
    </div>
  );
}

function Memory() {
  const { data, reload } = useApi<MemoryItem[]>('/memory');
  const [text, setText] = useState('');
  const toast = useToast();
  async function add() {
    if (!text.trim()) return;
    try {
      await api('/memory', { method: 'POST', body: JSON.stringify({ category: 'general', text: text.trim() }) });
      setText('');
      reload();
    } catch {
      toast(SAVE_FAILED);
    }
  }
  async function remove(item: MemoryItem) {
    try {
      await api(`/memory/${item.id}`, { method: 'DELETE' });
    } catch {
      return toast('No se pudo borrar. Probá de nuevo.');
    }
    reload();
    toast('Borrado.', async () => {
      await api('/memory', { method: 'POST', body: JSON.stringify({ category: item.category, text: item.text }) }).catch(() => toast(SAVE_FAILED));
      reload();
    });
  }
  return (
    <div className="card">
      <div className="kicker"><Icon name="brain" small />Lo que el coach sabe de vos</div>
      {(data ?? []).map((m) => (
        <div className="row goal" key={m.id} style={{ justifyContent: 'space-between' }}>
          <div><div>{m.text}</div><div className="mut3">{m.source === 'ai' ? 'Lo anotó el coach' : 'Lo anotaste vos'}</div></div>
          <button type="button" className="chip icon danger" aria-label={`Borrar: ${m.text}`} onClick={() => remove(m)}><Icon name="trash" small /></button>
        </div>
      ))}
      {data?.length === 0 && <div className="mut">Todavía nada. Lo va llenando el coach cuando charlan.</div>}
      <form className="row" style={{ gap: 8, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input className="input" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Agregar algo que tenga que saber" aria-label="Nuevo recuerdo" />
        <button type="submit" className="btn icon" aria-label="Agregar"><Icon name="check" /></button>
      </form>
    </div>
  );
}

export function Settings() {
  const { data, reload } = useApi<SettingsData>('/settings');
  const { data: goals } = useApi<GoalView[]>('/goals');
  return (
    <Screen title="Ajustes" back="/">
      <div className="card list">
        <Link to="/ajustes/metas" className="act linkcard">
          <div className="aico"><Icon name="flag" /></div>
          <div className="ab"><div className="an">Metas</div><div className="am">{goals ? goals.map((g) => g.label).join(' · ') || 'Sin metas' : '…'}</div></div>
          <Icon name="chev" small />
        </Link>
      </div>
      {data && <CaloriePhase value={data.caloriePhase} onChange={reload} />}
      <Memory />
      {data && (
        <div className="card">
          <div className="kicker"><Icon name="spark" small />IA</div>
          <div className="kv"><span>Gasto del mes</span><b className="num">US$ {num(data.aiUsdThisMonth, 2)}</b></div>
          <div className="mut3">{data.aiConfigured ? 'Pasa al modelo más barato desde US$ 4 en el mes.' : 'Falta la clave de la IA: las charlas quedan apagadas.'}</div>
        </div>
      )}
      <div className="mut3" style={{ textAlign: 'center', margin: '8px 0 24px' }}>Falcore · {shortDate(new Date().toISOString().slice(0, 10))}</div>
    </Screen>
  );
}
