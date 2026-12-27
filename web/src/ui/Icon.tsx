import type { CSSProperties } from 'react';

export type IconName =
  | 'run' | 'gym' | 'moon' | 'heart' | 'pulse' | 'bat' | 'sync' | 'watch' | 'chat' | 'chev' | 'sun' | 'cal'
  | 'dots' | 'flame' | 'target' | 'spark' | 'phone' | 'pill' | 'book' | 'cup' | 'fork' | 'bed' | 'tread' | 'road'
  | 'up' | 'eq' | 'gear' | 'trash' | 'check' | 'brain' | 'mic' | 'send' | 'flag' | 'edit' | 'list' | 'chart'
  | 'bell' | 'db' | 'close' | 'plus' | 'minus' | 'down' | 'search' | 'pin' | 'heat' | 'storm' | 'rain' | 'wind' | 'cold';

export function Icon({ name, small = false, style }: { name: IconName; small?: boolean; style?: CSSProperties }) {
  return (
    <svg className={small ? 'ic sm' : 'ic'} style={style} aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** At the end of a card's title: it opens something. */
export const Chevron = () => <Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} />;
