// How today's recovery numbers read against your own baseline, and what each reading usually means.
// The words describe and never advise: whether to train hard is talked over with the coach, who sees everything together.

export type HrvStatus = 'low' | 'balanced' | 'high';
export type RestingHrStatus = 'normal' | 'elevated';
export type BodyBatteryLevel = 'low' | 'medium' | 'good' | 'high';

const RESTING_HR_ALERT = 5;

export function hrvStatus(value: number, [low, high]: [number, number]): HrvStatus {
  if (value < low) return 'low';
  return value > high ? 'high' : 'balanced';
}

export function restingHrStatus(value: number, baseline: number): RestingHrStatus {
  return value - baseline >= RESTING_HR_ALERT ? 'elevated' : 'normal';
}

export function bodyBatteryLevel(value: number): BodyBatteryLevel {
  if (value <= 25) return 'low';
  if (value <= 50) return 'medium';
  return value <= 75 ? 'good' : 'high';
}

/** A metric's reading: a short title and what it usually means. */
export type Reading = readonly [title: string, text: string];

const HRV_READINGS: Record<HrvStatus, Reading> = {
  balanced: ['Dentro de tu rango', 'Tu HRV está donde suele estar: el cuerpo viene recuperándose como siempre.'],
  low: ['Por debajo de tu rango', 'Suele pasar con cansancio, poco sueño, estrés o algo que se viene.'],
  high: ['Por encima de tu rango', 'Suele pasar después de unos días tranquilos o de dormir bien.'],
};

const RESTING_HR_READINGS: Record<RestingHrStatus, Reading> = {
  normal: ['En tu línea de base', 'Tu pulso en reposo está como siempre.'],
  elevated: ['Más alta que de costumbre', 'Cinco o más pulsaciones sobre tu promedio. Suele pasar con cansancio, calor, alcohol o algo que se viene.'],
};

const BODY_BATTERY_READINGS: Record<BodyBatteryLevel, Reading> = {
  low: ['Baja', 'Queda poca energía. Suele pasar después de un día exigente, mucho estrés o una noche corta.'],
  medium: ['Media', 'Queda la mitad de la energía, más o menos.'],
  good: ['Buena', 'Tenés buena parte de la energía cargada.'],
  high: ['Alta', 'Estás casi con la carga completa. Suele pasar después de una buena noche.'],
};

export const hrvReading = (status: HrvStatus): Reading => HRV_READINGS[status];
export const restingHrReading = (status: RestingHrStatus): Reading => RESTING_HR_READINGS[status];
export const bodyBatteryReading = (level: BodyBatteryLevel): Reading => BODY_BATTERY_READINGS[level];

/** The sleep score in Garmin's words, and what each band usually means. */
export function sleepReading(score: number): Reading {
  if (score >= 90) return ['Excelente', 'Una noche larga y tranquila, de las que más recuperan.'];
  if (score >= 80) return ['Bueno', 'Una noche que recupera bien.'];
  if (score >= 60) return ['Regular', 'Algo faltó: horas, sueño profundo o calma.'];
  return ['Malo', 'Una noche corta o cortada. Suele pasar con estrés, alcohol o horarios cambiados.'];
}
