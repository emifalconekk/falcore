import { useState } from 'react';
import { Link } from 'react-router';
import type { GoalView, MemoryItem, SleepGoal } from '@panel/core';
import { api, useApi } from '../lib/api';
import { num, shortDate } from '../lib/format';
import { SLEEP_GOALS } from '../lib/sleepGoals';
import { Icon } from '../ui/Icon';
import { Screen } from '../ui/Screen';
import { PushSetting } from './PushSetting';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { AiSpendSheet } from './AiSpend';
import { useToast } from '../ui/Toast';

type SettingsData = { aiUsdThisMonth: number; aiConfigured: boolean };
const SAVE_FAILED = 'No se pudo guardar. Probá de nuevo.';

function MemoryLine({ item, onRemove, onSaved }: { item: MemoryItem; onRemove: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const toast = useToast();
  async function save() {
    if (!draft?.trim()) return;
    try {
      await api(`/memory/${item.id}`, { method: 'PUT', body: JSON.stringify({ text: draft.trim() }) });
      setDraft(null);
      onSaved();
    } catch {
      toast(SAVE_FAILED);
    }
  }
  if (draft !== null) {
    return (
      <form className="row goal" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <input className="input" value={draft} maxLength={500} autoFocus onChange={(e) => setDraft(e.target.value)} aria-label="Editar recuerdo" />
        <button type="submit" className="btn icon" aria-label="Guardar"><Icon name="check" /></button>
        <button type="button" className="chip icon" aria-label="Cancelar" onClick={() => setDraft(null)}><Icon name="close" small /></button>
      </form>
    );
  }
  return (
    <div className="row goal" style={{ justifyContent: 'space-between', gap: 8 }}>
      <div><div>{item.text}</div><div className="mut3">{item.source === 'ai' ? 'Lo anotó el coach' : 'Lo anotaste vos'}</div></div>
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="chip icon" aria-label={`Editar: ${item.text}`} onClick={() => setDraft(item.text)}><Icon name="edit" small /></button>
        <button type="button" className="chip icon danger" aria-label={`Borrar: ${item.text}`} onClick={onRemove}><Icon name="trash" small /></button>
      </div>
    </div>
  );
}

/** The lines grouped by their section, in the order the API sends them. */
function bySection(items: MemoryItem[]): [string, MemoryItem[]][] {
  const sections = new Map<string, MemoryItem[]>();
  for (const item of items) sections.set(item.category, [...(sections.get(item.category) ?? []), item]);
  return [...sections];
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
      <div className="mut3">Es todo lo que el coach usa sobre vos: lo que cambies acá cambia la próxima charla.</div>
      {bySection(data ?? []).map(([section, items]) => (
        <section key={section}>
          <h3 className="mem-section">{section === 'general' ? 'General' : section}</h3>
          {items.map((m) => <MemoryLine key={m.id} item={m} onRemove={() => remove(m)} onSaved={reload} />)}
        </section>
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
  const { data } = useApi<SettingsData>('/settings');
  const { data: goals } = useApi<GoalView[]>('/goals');
  const { data: sleepGoals } = useApi<SleepGoal[]>('/sleep-goals');
  const [detail, openDetail, closeDetail] = useSheetParam();
  return (
    <Screen title="Ajustes" back="/">
      <div className="card list">
        <Link to="/ajustes/metas" className="act linkcard">
          <div className="aico"><Icon name="flag" /></div>
          <div className="ab"><div className="an">Metas de carrera</div><div className="am">{goals ? goals.map((g) => g.label).join(' · ') || 'Sin metas' : '…'}</div></div>
          <Icon name="chev" small />
        </Link>
        <Link to="/ajustes/metas-sueno" className="act linkcard">
          <div className="aico"><Icon name="moon" /></div>
          <div className="ab"><div className="an">Metas de sueño</div><div className="am">{sleepGoals ? sleepGoals.map((g) => SLEEP_GOALS[g.kind].text(g.target)).join(' · ') || 'Sin metas' : '…'}</div></div>
          <Icon name="chev" small />
        </Link>
      </div>
      <Memory />
      <PushSetting />
      {data && (
        <button type="button" className="card tap" aria-haspopup="dialog" aria-label="Gasto de IA del mes" onClick={() => openDetail('ia')} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
          <div className="kicker"><Icon name="spark" small />IA<Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} /></div>
          <div className="kv"><span>Gasto del mes</span><b className="num">US$ {num(data.aiUsdThisMonth, 2)}</b></div>
          <div className="mut3">{data.aiConfigured ? 'Pasa al modelo más barato desde US$ 4 en el mes.' : 'Falta la clave de la IA: las charlas quedan apagadas.'}</div>
        </button>
      )}
      <Sheet open={detail === 'ia'} title="Gasto de IA" onClose={closeDetail}>
        {detail === 'ia' && <AiSpendSheet />}
      </Sheet>
      <div className="mut3" style={{ textAlign: 'center', margin: '8px 0 24px' }}>Falcore · {shortDate(new Date().toISOString().slice(0, 10))}</div>
    </Screen>
  );
}
