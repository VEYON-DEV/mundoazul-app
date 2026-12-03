import { Circle, Ellipse, G, Path } from 'react-native-svg';
import { blob, crown, grove, onOrbit, orbitAngle, orbitArc, type PlanetDesign, treeMark } from './design';

const BEDS = [0, 5, 10] as const;
const LEAVES = Array.from({ length: 8 }, (_, i) => 0.04 + i * 0.06);

/** Jardín de la Vida: el invernadero, el árbol frutal y el espantapájaros; su anillo es una enredadera. */
export const vida: PlanetDesign = {
  grass: '#7CCB6B',
  land: [crown(1), blob(46, 66, 23, 15, [1, 0.94, 1.08, 1, 0.9, 1.06, 1, 0.96]), blob(75, 74, 8, 6, [1, 1.1, 0.9, 1.05, 1])],
  surface: (p) => (
    <>
      {BEDS.map((dy) => (
        <G key={dy}>
          <Path d={`M30 ${59 + dy}L52 ${56 + dy}L52.6 ${59 + dy}L30.6 ${62 + dy}Z`} fill={p.soil} />
          {[33, 38, 43, 48].map((x) => (
            <Circle key={x} cx={x} cy={59.6 + dy - (x - 30) * 0.136} r={1.1} fill={p.leaf} />
          ))}
        </G>
      ))}
      <Circle cx={63} cy={61} r={2.4} fill={p.rock} />
      <Circle cx={63} cy={61} r={1.4} fill={p.glass} />
      {grove([[60, 72, 2.4], [26, 52, 2.2], [36, 38, 2.2], [64, 40, 2.2]], p.leafDark, '#F59E0B')}
    </>
  ),
  landmarks: [
    {
      // Invernadero.
      at: -22,
      height: 11,
      outline: 'M-8 2V-4A8 7 0 0 1 8-4V2Z',
      draw: (p) => (
        <>
          <Path d="M-8 2V-4A8 7 0 0 1 8-4V2Z" fill={p.glass} stroke={p.wall} strokeWidth={0.8} />
          <Path d="M-4 2V-10M0 2V-11M4 2V-10M-8-4H8" stroke={p.wall} strokeWidth={0.6} />
          <Circle cx={-5.4} cy={0.4} r={1.3} fill={p.leaf} />
          <Circle cx={-1.6} cy={0.6} r={1.2} fill={p.leafDark} />
          <Circle cx={2.4} cy={0.4} r={1.3} fill={p.leaf} />
          <Circle cx={5.6} cy={0.6} r={1.1} fill={p.leafDark} />
        </>
      ),
    },
    treeMark(16, 17, 6.4, (p) => p.leaf, () => '#F59E0B'),
    {
      // Espantapájaros.
      at: 40,
      height: 11,
      outline: 'M-3.6-4.4V-5.6H-2.2V-9.4L-1-11H1L2.2-9.4V-5.6H3.6V-4.4H0.6V2H-0.6V-4.4Z',
      draw: (p) => (
        <>
          <Path d="M0 2V-7.6M-3.4-5H3.4" stroke={p.trunk} strokeWidth={1} strokeLinecap="round" />
          <Path d="M-1.6-6.2H1.6V-2.6H-1.6Z" fill={p.accent} />
          <Circle cx={0} cy={-8.4} r={1.3} fill={p.sand} />
          <Path d="M-2.2-9.4H2.2L1-11H-1Z" fill={p.trunk} />
        </>
      ),
    },
  ],
  orbit: {
    // Enredadera con hojas.
    back: (p) => <Path d={orbitArc('back')} fill="none" stroke={p.leafDark} strokeWidth={1.6} opacity={0.55} />,
    front: (p) => (
      <>
        <Path d={orbitArc('front')} fill="none" stroke={p.leafDark} strokeWidth={1.8} />
        {LEAVES.map((t, i) => {
          const [x, y] = onOrbit(t);
          return <Ellipse key={t} cx={x} cy={y} rx={2.2} ry={1.1} fill={i % 2 ? p.leafDark : p.leaf} transform={`rotate(${orbitAngle(t) + (i % 2 ? 35 : -35)} ${x} ${y})`} />;
        })}
      </>
    ),
  },
};
