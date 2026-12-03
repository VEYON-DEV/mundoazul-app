import { Circle, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, houseMark, orbitArc, type PlanetDesign } from './design';

/** Camino de la Autonomía: la casita y la llave gigante; su anillo es un camino de piedras. */
export const autonomia: PlanetDesign = {
  grass: '#8FCF86',
  land: [crown(), blob(44, 66, 22, 14, [1, 0.9, 1.08, 1, 0.94, 1.1, 1, 0.92]), blob(74, 76, 9, 6, [1, 1.1, 0.9, 1, 1.05])],
  surface: (p) => (
    <>
      <Path d="M28 74Q40 62 52 70T70 60" fill="none" stroke={p.sand} strokeWidth={2.4} strokeDasharray="2 2.2" strokeLinecap="round" />
      <Rect x={50} y={74} width={9} height={3.4} rx={0.6} fill={p.soil} />
      {[52, 55, 58].map((x) => (
        <Circle key={x} cx={x - 0.5} cy={75.7} r={0.9} fill={p.leaf} />
      ))}
      {grove([[28, 58, 2.2], [40, 56, 2], [62, 62, 2.2], [36, 38, 2], [64, 40, 2.2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    houseMark(-14),
    {
      // Llave gigante.
      at: 28,
      height: 18.1,
      outline: 'M-0.9 2V-11A3.6 3.6 0 1 1 0.9-11V-5H2.5V-3.6H0.9V-2H3.3V-0.4H0.9V2Z',
      draw: (p) => (
        <>
          <Circle cx={0} cy={-14.5} r={3.6} fill={p.gold} />
          <Circle cx={0} cy={-14.5} r={1.4} fill={p.accentDark} />
          <Rect x={-0.9} y={-11.4} width={1.8} height={13.4} fill={p.gold} />
          <Rect x={0.9} y={-2} width={2.4} height={1.6} fill={p.gold} />
          <Rect x={0.9} y={-5} width={1.6} height={1.4} fill={p.gold} />
        </>
      ),
    },
  ],
  orbit: {
    // Camino de piedras alrededor.
    back: (p) => <Path d={orbitArc('back')} fill="none" stroke={p.sand} strokeWidth={2.4} strokeDasharray="2.2 3" strokeLinecap="round" opacity={0.55} />,
    front: (p) => <Path d={orbitArc('front')} fill="none" stroke={p.sand} strokeWidth={2.6} strokeDasharray="2.2 3" strokeLinecap="round" />,
  },
};
