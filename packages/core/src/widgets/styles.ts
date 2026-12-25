// The colors a home-screen widget can wear. The background is a top-left to bottom-right gradient.
export type Palette = {
  text: string; soft: string; track: string; ink: string;
  green: string; cyan: string; orange: string; blue: string; accent: string; yellow: string; purple: string; red: string;
};
export type WidgetStyle = { id: string; name: string; background: readonly string[]; palette: Palette };

const DARK: Palette = {
  text: '#ffffff', soft: '#cdd1de', track: '#ffffff2b', ink: '#04250d',
  green: '#4be075', cyan: '#64d2ff', orange: '#ffa726', blue: '#3d9bff', accent: '#7cbcff', yellow: '#ffd60a', purple: '#d38cff', red: '#ff7a88',
};
const LIGHT: Palette = {
  text: '#10131c', soft: '#4b5164', track: '#10131c24', ink: '#ffffff',
  green: '#14803a', cyan: '#0a6fa8', orange: '#b85c00', blue: '#0060df', accent: '#0060df', yellow: '#8a6100', purple: '#8a2fc4', red: '#c9253c',
};
/** iOS paints lock-screen widgets in one color, so only the alpha counts. */
export const LOCK_PALETTE: Palette = {
  text: '#ffffff', soft: '#ffffff', track: '#ffffff40', ink: '#000000',
  green: '#ffffff', cyan: '#ffffff', orange: '#ffffff', blue: '#ffffff', accent: '#ffffff', yellow: '#ffffff', purple: '#ffffff', red: '#ffffff',
};

export const WIDGET_STYLES: readonly WidgetStyle[] = [
  { id: 'noche', name: 'Noche', background: ['#0a2158', '#05070f', '#1b0b36'], palette: DARK },
  { id: 'negro', name: 'Negro', background: ['#000000', '#000000'], palette: DARK },
  { id: 'grafito', name: 'Grafito', background: ['#3a3b42', '#1d1e23'], palette: DARK },
  { id: 'oceano', name: 'Océano', background: ['#0b6b8a', '#062a4a'], palette: DARK },
  { id: 'atardecer', name: 'Atardecer', background: ['#7c2348', '#2a1145'], palette: DARK },
  { id: 'claro', name: 'Claro', background: ['#ffffff', '#e6ebf5'], palette: LIGHT },
];
