import { TODAY_CARDS, type TodayCard } from '@panel/core';
import { CARD_NAMES } from '../lib/todayCards';
import { Icon } from '../ui/Icon';

/** Today's layout editor: remove, add and reorder with buttons (each a 44 px target, usable without dragging). */
export function EditToday({ cards, onChange }: { cards: TodayCard[]; onChange: (next: TodayCard[]) => void }) {
  const hidden = TODAY_CARDS.filter((c) => !cards.includes(c));
  function move(index: number, by: -1 | 1) {
    const next = [...cards];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
  }
  return (
    <>
      <div className="grphead"><span>En Hoy</span></div>
      {cards.length === 0 && <p className="mut">Hoy está vacío. Agregá algo de abajo.</p>}
      <ul className="edit-list">
        {cards.map((c, i) => (
          <li key={c} className="edit-row">
            <button type="button" className="chip icon danger" aria-label={`Quitar ${CARD_NAMES[c]}`} onClick={() => onChange(cards.filter((x) => x !== c))}>
              <Icon name="minus" small />
            </button>
            <span>{CARD_NAMES[c]}</span>
            <button type="button" className="chip icon" aria-label={`Subir ${CARD_NAMES[c]}`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="up" small /></button>
            <button type="button" className="chip icon" aria-label={`Bajar ${CARD_NAMES[c]}`} disabled={i === cards.length - 1} onClick={() => move(i, 1)}><Icon name="down" small /></button>
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <div className="sheet-section">
          <div className="grphead"><span>Para agregar</span></div>
          <ul className="edit-list">
            {hidden.map((c) => (
              <li key={c} className="edit-row">
                <button type="button" className="chip icon add" aria-label={`Agregar ${CARD_NAMES[c]}`} onClick={() => onChange([...cards, c])}>
                  <Icon name="plus" small />
                </button>
                <span>{CARD_NAMES[c]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
