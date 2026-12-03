import { Circle, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, onOrbit, orbitAngle, orbitArc, type PlanetDesign, treeMark } from './design';

const HEART = 'M0-3.6C-1-5.2-7.6-8.4-7.6-12.6C-7.6-15.6-5.2-17.4-3-17.4C-1.6-17.4-0.5-16.6 0-15.6C0.5-16.6 1.6-17.4 3-17.4C5.2-17.4 7.6-15.6 7.6-12.6C7.6-8.4 1-5.2 0-3.6Z';
const FLAGS = Array.from({ length: 8 }, (_, i) => 0.05 + i * 0.055);

/** Plaza de los Vínculos: el corazón gigante y la glorieta; su anillo lleva banderines de fiesta. */
export const vinculos: PlanetDesign = {
  grass: '#8FCF86',
  land: [crown(), blob(44, 66, 22, 14, [1, 0.92, 1.06, 1, 0.9, 1.1, 1, 0.95]), blob(72, 80, 9, 5, [1, 1.15, 0.9, 1, 1.05])],
  surface: (p) => (
    <>
      <Path d={blob(44, 64, 10, 6, [1, 1.05, 0.95, 1, 1.05, 0.95])} fill={p.accentLight} />
      <Circle cx={44} cy={64} r={2.4} fill={p.glass} stroke={p.rock} strokeWidth={0.8} />
      <Rect x={56} y={68} width={4} height={2.2} rx={0.5} fill={p.trunk} />
      <Rect x={30} y={70} width={4} height={2.2} rx={0.5} fill={p.trunk} />
      {grove([[26, 58, 2.2], [60, 58, 2.2], [52, 78, 2], [36, 38, 2], [64, 40, 2.2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    {
      // Corazón gigante sobre su pedestal.
      at: 0,
      height: 17.4,
      outline: `M-5 2V-3H5V2Z${HEART}`,
      draw: (p) => (
        <>
          <Rect x={-5} y={-3} width={10} height={5} fill={p.rock} />
          <Path d={HEART} fill={p.accent} />
          <Path d="M-5.4-13.2C-5.4-14.8-4.2-15.6-3-15.6" fill="none" stroke="#FFFFFF" strokeWidth={1} strokeLinecap="round" opacity={0.55} />
        </>
      ),
    },
    {
      // Glorieta.
      at: -32,
      height: 11,
      outline: 'M-5 2V-7H-6L0-11L6-7H5V2Z',
      draw: (p) => (
        <>
          <Rect x={-5} y={-0.5} width={10} height={2.5} fill={p.wall} />
          <Path d="M-4.2-0.5V-7M4.2-0.5V-7M0-0.5V-7" stroke={p.wall} strokeWidth={1.1} />
          <Path d="M-6-7L0-11L6-7Z" fill={p.accent} />
        </>
      ),
    },
    treeMark(30, 12, 4.4, (p) => p.leaf),
  ],
  orbit: {
    // Banderines de fiesta.
    back: (p) => <Path d={orbitArc('back')} fill="none" stroke={p.line} strokeWidth={0.5} opacity={0.3} />,
    front: (p) => (
      <>
        <Path d={orbitArc('front')} fill="none" stroke={p.line} strokeWidth={0.5} opacity={0.4} />
        {FLAGS.map((t, i) => {
          const [x, y] = onOrbit(t);
          return <Path key={t} d={`M${x - 1.6} ${y}H${x + 1.6}L${x} ${y + 3.2}Z`} fill={p.flags[i % p.flags.length]} transform={`rotate(${orbitAngle(t) + 180} ${x} ${y})`} />;
        })}
      </>
    ),
  },
};
