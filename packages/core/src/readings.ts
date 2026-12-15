// How today's recovery numbers read against your own baseline. The words live in the web.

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
