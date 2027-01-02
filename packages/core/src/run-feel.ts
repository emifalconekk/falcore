// What the athlete logs on the watch when a run ends: how it felt (five faces) and the effort.

/** Each face in words, from 1 to 5. */
export const FEEL_NAMES = ['Muy mala', 'Mala', 'Normal', 'Buena', 'Muy buena'] as const;

const reading = (value: unknown, min: number): value is number => typeof value === 'number' && value >= min && value <= 100;

/** Garmin sends the faces as 0, 25, 50, 75 and 100. */
export const feelFromGarmin = (value: unknown): number | null => (reading(value, 0) ? Math.round(value / 25) + 1 : null);

/** Garmin sends the effort from 10 to 100. */
export const rpeFromGarmin = (value: unknown): number | null => (reading(value, 10) ? Math.round(value / 10) : null);
