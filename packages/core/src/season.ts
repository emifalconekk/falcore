export type Season = 'summer' | 'autumn' | 'winter' | 'spring';

// Southern hemisphere: December starts summer, so month % 12 groups the year in threes.
const SEASONS: Season[] = ['summer', 'autumn', 'winter', 'spring'];

const montevideoMonth = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Montevideo', month: 'numeric' });

/** Season on that day in Montevideo: the user lives there, whatever timezone the device reports. */
export function seasonOf(date: Date): Season {
  return SEASONS[Math.floor((Number(montevideoMonth.format(date)) % 12) / 3)]!;
}
