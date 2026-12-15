const MM_SS = /^(\d{1,3}):([0-5]\d)$/;
const H_MM_SS = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/;
// The iPhone number pad has no colon, so "2100" means 21:00 and "14804" means 1:48:04.
const DIGITS = /^\d{3,5}$/;

function withColons(digits: string): string {
  const secs = digits.slice(-2);
  const rest = digits.slice(0, -2);
  return rest.length === 3 ? `${rest[0]}:${rest.slice(1)}:${secs}` : `${rest}:${secs}`;
}

/** Seconds from "mm:ss", "h:mm:ss" or the same digits without colons; null for anything else. */
export function parseDuration(text: string): number | null {
  const trimmed = DIGITS.test(text.trim()) ? withColons(text.trim()) : text.trim();
  const short = MM_SS.exec(trimmed);
  if (short) return Number(short[1]) * 60 + Number(short[2]);
  const long = H_MM_SS.exec(trimmed);
  if (long) return Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3]);
  return null;
}

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, '0');
  if (hours === 0) return `${minutes}:${secs}`;
  return `${hours}:${String(minutes).padStart(2, '0')}:${secs}`;
}
