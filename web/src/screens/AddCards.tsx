import { TODAY_CARDS, type TodayCard } from '@panel/core';
import { CARDS } from '../lib/todayCards';
import { Icon } from '../ui/Icon';

/** The gallery of cards Today is not showing yet; one tap adds it at the end. */
export function AddCards({ shown, onAdd }: { shown: TodayCard[]; onAdd: (card: TodayCard) => void }) {
  const hidden = TODAY_CARDS.filter((c) => !shown.includes(c));
  if (hidden.length === 0) return <p className="mut">Ya tenés todas las tarjetas en Hoy.</p>;
  return (
    <ul className="gallery">
      {hidden.map((c) => (
        <li key={c}>
          <button type="button" className="gallery-item tap" aria-label={`Agregar ${CARDS[c].name}`} aria-describedby={`about-${c}`} onClick={() => onAdd(c)}>
            <span className="gallery-icon" aria-hidden="true"><Icon name={CARDS[c].icon} /></span>
            <span className="gallery-text">
              <b>{CARDS[c].name}</b>
              <span id={`about-${c}`} className="mut">{CARDS[c].about}</span>
            </span>
            <span className="gallery-add" aria-hidden="true"><Icon name="plus" small /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
