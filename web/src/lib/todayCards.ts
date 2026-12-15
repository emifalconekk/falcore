import { useState } from 'react';
import { DEFAULT_TODAY_CARDS, validTodayCards, type TodayCard } from '@panel/core';
import type { IconName } from '../ui/Icon';
import { useToast } from '../ui/Toast';
import { api, CACHE_PREFIX, useApi } from './api';

type CardInfo = { name: string; icon: IconName; about: string; wide: boolean };

/** What each card is called, its icon, what it shows (for the gallery) and whether it takes the full width. */
export const CARDS: Record<TodayCard, CardInfo> = {
  run: { name: 'Corrida de hoy', icon: 'run', about: 'La sesión del plan, para calle o cinta, y el mejor horario', wide: true },
  vdot: { name: 'VDOT', icon: 'target', about: 'Tu nivel de hoy y cuánto te falta para cada meta', wide: true },
  sueno: { name: 'Sueño', icon: 'moon', about: 'Puntaje y horas de anoche', wide: false },
  battery: { name: 'Body Battery', icon: 'bat', about: 'La energía con la que arrancaste el día', wide: false },
  hrv: { name: 'HRV', icon: 'pulse', about: 'Tu recuperación contra tu rango normal', wide: false },
  fc: { name: 'FC en reposo', icon: 'heart', about: 'Tu pulso en reposo contra tu promedio', wide: false },
  gym: { name: 'Gimnasio', icon: 'gym', about: 'Qué rutina toca hoy y si ya la hiciste', wide: true },
  calories: { name: 'Calorías', icon: 'flame', about: 'Lo que quemaste contra tu meta del día', wide: true },
  week: { name: 'Semana', icon: 'cal', about: 'Lo que corriste y lo que falta de la semana', wide: true },
  lastRun: { name: 'Última corrida', icon: 'road', about: 'Distancia, ritmo, pulso y esfuerzo de la última', wide: true },
  race: { name: 'Próxima carrera', icon: 'flag', about: 'Cuántos días faltan y cuánto VDOT te falta', wide: false },
  load: { name: 'Carga', icon: 'chart', about: 'Si estás cargando de más o de menos esta semana', wide: false },
  steps: { name: 'Pasos', icon: 'up', about: 'Los pasos de hoy contra tu promedio', wide: false },
  weight: { name: 'Peso', icon: 'eq', about: 'Tu último pesaje y cómo viene el mes', wide: false },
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
