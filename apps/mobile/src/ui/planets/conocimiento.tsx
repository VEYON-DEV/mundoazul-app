import { G, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, onOrbit, orbitArc, type PlanetDesign } from './design';

const BOOK = onOrbit(0.36);

/** Reino del Conocimiento: el faro dorado y el castillo-biblioteca; un libro abierto le da vueltas. */
export const conocimiento: PlanetDesign = {
  grass: '#8FCF86',
  land: [crown(), blob(42, 67, 21, 14, [1, 0.95, 1.1, 1, 0.9, 1.05, 1, 0.95]), blob(72, 72, 10, 8, [1, 1.1, 0.9, 1, 1.05])],
  surface: (p) => (
    <>
      <Path d="M24 76Q40 82 58 75T80 66" fill="none" stroke={p.sand} strokeWidth={2.2} strokeLinecap="round" />
      <Rect x={33} y={66} width={12} height={3} rx={0.5} fill={p.flags[0]} />
      <Rect x={34} y={63} width={10.5} height={3} rx={0.5} fill={p.flags[3]} />
      <Rect x={35} y={60} width={9} height={3} rx={0.5} fill={p.flags[2]} />
      <Path d="M44 67.5H45M43.5 64.5H44.5M43 61.5H44" stroke="#FFFFFF" strokeWidth={0.8} />
      {grove([[26, 58, 2.2], [58, 58, 2.2], [66, 76, 2], [36, 38, 2], [64, 40, 2.2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    {
      // Faro dorado.
      at: 12,
      height: 23.5,
      outline: 'M-3.6 2L-2.9-15.8H-3.6V-17.2H-2V-21H-2.8L0-23.5L2.8-21H2V-17.2H3.6V-15.8H2.9L3.6 2Z',
      draw: (p) => (
        <>
          <Path d="M-3.6 2L-2.6-16H2.6L3.6 2Z" fill={p.wall} />
          <Path d="M-3.3-3.6L-3.1-7.2H3.1L3.3-3.6Z" fill={p.accent} />
          <Path d="M-3-10.4L-2.8-13.6H2.8L3-10.4Z" fill={p.accent} />
          <Rect x={-3.6} y={-17.2} width={7.2} height={1.4} fill={p.accentDark} />
          <Rect x={-2} y={-21} width={4} height={3.8} fill={p.glow} />
          <Path d="M-2.8-21L0-23.5L2.8-21Z" fill={p.accent} />
        </>
      ),
    },
    {
      // Castillo-biblioteca con torres de techo escalonado.
      at: -26,
      height: 13.5,
      outline: 'M-6.5 2V-9H-6.8L-5-13.5L-3.2-9H-3.5V-6H3.5V-9H3.2L5-13.5L6.8-9H6.5V2Z',
      draw: (p) => (
        <>
          <Rect x={-4} y={-6} width={8} height={8} fill={p.wall} />
          <Rect x={-6.5} y={-9} width={3} height={11} fill={p.rock} />
          <Rect x={3.5} y={-9} width={3} height={11} fill={p.rock} />
          <Path d="M-6.8-9L-5-13.5L-3.2-9ZM3.2-9L5-13.5L6.8-9Z" fill={p.accent} />
          <Path d="M-1.4 2V-1.6A1.4 1.4 0 0 1 1.4-1.6V2Z" fill={p.trunk} />
        </>
      ),
    },
  ],
  orbit: {
    // Un libro abierto da vueltas como luna.
    back: (p) => <Path d={orbitArc('back')} fill="none" stroke={p.accentLight} strokeWidth={1} opacity={0.6} />,
    front: (p) => (
      <>
        <Path d={orbitArc('front')} fill="none" stroke={p.accentLight} strokeWidth={1.1} />
        <G transform={`translate(${BOOK[0]} ${BOOK[1] - 1.5}) rotate(-8)`}>
          <Path d="M-4.4 0Q-2.2-1.5 0 0Q2.2-1.5 4.4 0V3.2Q2.2 1.7 0 3.2Q-2.2 1.7-4.4 3.2Z" fill={p.wall} stroke={p.accentDark} strokeWidth={0.6} />
          <Path d="M0 0V3.2" stroke={p.accentDark} strokeWidth={0.5} />
        </G>
      </>
    ),
  },
};
