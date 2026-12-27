import { useState } from 'react';
import type { MemoryItem } from '@panel/core';
import { api, useApi } from '../lib/api';
import { Icon } from '../ui/Icon';
import { Rows } from '../ui/Rows';
import { Screen } from '../ui/Screen';
import { useToast } from '../ui/Toast';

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

/** Everything the coach knows about Emilio, by section, to read and edit. */
export function MemoryScreen() {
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
    <Screen title="Lo que el coach sabe de vos" back="/ajustes">
      <div className="mut3" style={{ margin: '0 4px 12px' }}>Es todo lo que el coach usa sobre vos: lo que cambies acá cambia la próxima charla.</div>
      <div className="card">
        {data && <Rows items={bySection(data)} id={([section]) => section}>{([section, items]) => (
          <section>
            <h3 className="mem-section">{section === 'general' ? 'General' : section}</h3>
            <Rows items={items} id={(m) => m.id}>{(m) => <MemoryLine item={m} onRemove={() => remove(m)} onSaved={reload} />}</Rows>
          </section>
        )}</Rows>}
        {data?.length === 0 && <div className="mut">Todavía nada. Lo va llenando el coach cuando charlan.</div>}
        <form className="row" style={{ gap: 8, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <input className="input" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Agregar algo que tenga que saber" aria-label="Nuevo recuerdo" />
          <button type="submit" className="btn icon" aria-label="Agregar"><Icon name="check" /></button>
        </form>
      </div>
    </Screen>
  );
}
