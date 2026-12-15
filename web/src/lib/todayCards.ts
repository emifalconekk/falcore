import { useState } from 'react';
import { DEFAULT_TODAY_CARDS, validTodayCards, type TodayCard } from '@panel/core';
import { useToast } from '../ui/Toast';
import { api, CACHE_PREFIX, useApi } from './api';

export const CARD_NAMES: Record<TodayCard, string> = {
  run: 'Corrida de hoy', vdot: 'VDOT', sueno: 'Sueño', battery: 'Body Battery', hrv: 'HRV',
  fc: 'FC en reposo', gym: 'Gimnasio', calories: 'Calorías', load: 'Carga', steps: 'Pasos',
};

type Settings = { todayCards?: unknown };

/** Mirrors a saved layout into the cached /settings so a reload opens with it. */
function cacheLayout(cards: TodayCard[]) {
  const key = `${CACHE_PREFIX}/settings`;
  const cached = JSON.parse(localStorage.getItem(key) ?? '{}') as Settings;
  localStorage.setItem(key, JSON.stringify({ ...cached, todayCards: cards }));
}

/** Which cards Today shows and in what order; saving is optimistic and rolls back if it fails. */
export function useTodayCards(): [TodayCard[], (next: TodayCard[]) => void] {
  const { data } = useApi<Settings>('/settings');
  const [local, setLocal] = useState<TodayCard[] | null>(null);
  const toast = useToast();
  const saved = validTodayCards(data?.todayCards) ? data.todayCards : DEFAULT_TODAY_CARDS;
  const cards = local ?? saved;

  function save(next: TodayCard[]) {
    const before = cards;
    setLocal(next);
    cacheLayout(next);
    api('/settings/today-cards', { method: 'PUT', body: JSON.stringify({ cards: next }) }).catch(() => {
      setLocal(before);
      cacheLayout(before);
      toast('No se pudo guardar el cambio. Probá de nuevo.');
    });
  }
  return [cards, save];
}
