import { Circle, G, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, type Palette, type PlanetDesign, treeMark } from './design';

const LANTERNS = [
  [13, 44],
  [88, 40],
  [86, 76],
] as const;

/** Bosque de la Mente: la biblioteca con cúpula entre árboles morados; sin anillo, farolitos de papel que flotan. */
export const mente: PlanetDesign = {
  grass: '#7BC47F',
  land: [crown(2), blob(44, 65, 24, 16, [1, 0.95, 1.1, 1, 0.9, 1.05, 1, 0.9]), blob(75, 70, 9, 7, [1, 1.1, 0.9, 1.05, 1])],
  surface: (p) => (
    <>
      <Path d="M58 60h10v8h-8v-5h5" fill="none" stroke={p.leafDark} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      {grove([[28, 56, 2.6], [34, 63, 2.4], [26, 70, 2.2], [40, 74, 2.6], [50, 80, 2.2], [36, 44, 2.4], [62, 42, 2.4]], p.accent, p.accentLight)}
      {grove([[46, 56, 2.2], [32, 78, 2], [54, 70, 2.2], [74, 70, 2.4], [42, 36, 2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    {
      // Biblioteca-kiosko con cúpula.
      at: 0,
      height: 17,
      outline: 'M-7 2V0H-6V-8H-6.4A6.4 6.4 0 0 1 6.4-8H6V0H7V2ZM-0.5-14H0.5V-17H-0.5Z',
      draw: (p) => (
        <>
          <Rect x={-7} y={-0.4} width={14} height={2.4} fill={p.rock} />
          <Rect x={-6} y={-8} width={12} height={7.8} fill={p.wall} />
          <Path d="M-4-7.4V-0.6M4-7.4V-0.6" stroke={p.accentLight} strokeWidth={1.2} />
          <Path d="M-1.6-0.4V-3.6A1.6 1.6 0 0 1 1.6-3.6V-0.4Z" fill={p.accentDark} />
          <Path d="M-6.4-8A6.4 6.4 0 0 1 6.4-8Z" fill={p.accent} />
          <Path d="M-3.2-11A4.8 4.8 0 0 1 0-13.2" fill="none" stroke="#FFFFFF" strokeWidth={0.8} opacity={0.5} strokeLinecap="round" />
          <Path d="M0-14V-17" stroke={p.accentDark} strokeWidth={1} strokeLinecap="round" />
        </>
      ),
    },
    treeMark(-41, 11, 4, (p) => p.accentDark),
    treeMark(-24, 14, 4.8, (p) => p.accent),
    treeMark(24, 13, 4.6, (p) => p.accent),
    treeMark(41, 10, 3.8, (p) => p.accentDark),
  ],
  orbit: {
    // Sin anillo: farolitos de papel que flotan.
    front: (p) => LANTERNS.map(([x, y]) => <Lantern key={x} x={x} y={y} p={p} />),
  },
};

function Lantern({ x, y, p }: { x: number; y: number; p: Palette }) {
  return (
    <G>
      <Circle cx={x} cy={y} r={4.8} fill={p.glow} opacity={0.45} />
      <Rect x={x - 1.9} y={y - 2.5} width={3.8} height={5} rx={1.7} fill={p.gold} />
      <Rect x={x - 1.2} y={y - 3.3} width={2.4} height={0.9} fill={p.accentDark} />
      <Rect x={x - 1.2} y={y + 2.4} width={2.4} height={0.9} fill={p.accentDark} />
    </G>
  );
}
