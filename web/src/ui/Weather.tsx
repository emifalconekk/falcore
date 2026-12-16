// Weather alerts as the panel shows them: a line icon and a name per cause.
import type { WeatherAlert } from '@panel/core';
import type { IconName } from './Icon';

export const ALERT_NAME: Record<WeatherAlert, string> = {
  heat: 'Calor', storm: 'Tormenta eléctrica', rain: 'Lluvia fuerte', wind: 'Viento fuerte', cold: 'Frío',
};
const ALERT_ICON: Record<WeatherAlert, IconName> = { heat: 'heat', storm: 'storm', rain: 'rain', wind: 'wind', cold: 'cold' };
const ALERT_WHY: Record<WeatherAlert, string> = {
  heat: 'rocío de 18 °C o más todo el día',
  storm: 'pronóstico de tormenta',
  rain: 'más de 4 mm por hora',
  wind: 'ráfagas de más de 40 km/h',
  cold: 'sensación de menos de 2 °C',
};

/** ", aviso de tormenta eléctrica y viento fuerte", for screen readers. */
export function alertWords(alerts: WeatherAlert[]): string {
  if (!alerts.length) return '';
  const names = alerts.map((a) => ALERT_NAME[a].toLowerCase());
  return `, aviso de ${names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0]}`;
}

export function AlertIcon({ alert }: { alert: WeatherAlert }) {
  return <svg className="wx" aria-hidden="true"><use href={`#i-${ALERT_ICON[alert]}`} /></svg>;
}

export const alertWhy = (alerts: WeatherAlert[]) => alerts.map((a) => `${ALERT_NAME[a]}: ${ALERT_WHY[a]}`).join(' · ');
