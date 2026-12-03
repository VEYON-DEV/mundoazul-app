import { Ellipse, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, orbitArc, type PlanetDesign } from './design';

/** Valle del Movimiento: el cerrito con mirador y el arco de meta; su anillo es la pista de caminata. */
export const movimiento: PlanetDesign = {
  grass: '#9AD46F',
  land: [crown(1), blob(40, 66, 20, 13, [1, 0.9, 1.1, 1, 0.85, 1.1, 1, 0.95]), blob(72, 80, 8, 5, [1, 1.2, 0.9, 1, 1.1, 0.9])],
  surface: (p) => (
    <>
      <Path d="M56 50Q63 40 70 50Z" fill={p.grassDark} />
      <Path d="M30 46Q35 39 40 46Z" fill={p.grassDark} />
      <Ellipse cx={40} cy={66} rx={12} ry={6} fill="none" stroke={p.accent} strokeWidth={2.6} />
      <Ellipse cx={40} cy={66} rx={12} ry={6} fill="none" stroke="#FFFFFF" strokeWidth={0.5} strokeDasharray="2 2" />
      <Path d={blob(40, 66, 5, 2.4, [1, 1.1, 0.9, 1.05, 1])} fill={p.glass} />
      {grove([[26, 58, 2.4], [30, 75, 2.2], [56, 74, 2.6], [61, 61, 2.2], [64, 38, 2.4], [36, 36, 2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    {
      // Cerrito con escaleras y mirador.
      at: 26,
      height: 20,
      outline: 'M-11 2C-9-5-5-10.5-2.9-10.5V-15H-4.2L0-20L4.2-15H2.9V-10.5C5-10.5 9-5 11 2Z',
      draw: (p) => (
        <>
          <Path d="M-11 2C-9-5-5-10.5 0-10.5C5-10.5 9-5 11 2Z" fill={p.grassDark} />
          <Path d="M-6 1.5L-4.6-2.4L-3.1-4.4L-1.9-7.2L-0.6-9.4" fill="none" stroke={p.sand} strokeWidth={1.4} strokeLinecap="round" />
          <Path d="M-2.6-10.5V-15.2M2.6-10.5V-15.2M-2.8-12.6H2.8" stroke={p.trunk} strokeWidth={1.1} strokeLinecap="round" />
          <Path d="M-4.2-15L0-20L4.2-15Z" fill={p.accent} />
        </>
      ),
    },
    {
      // Arco de meta a cuadros.
      at: -30,
      height: 11,
      outline: 'M-5.4 2V-7.8H-5.8V-11H5.8V-7.8H5.4V2H4V-7.8H-4V2Z',
      draw: (p) => (
        <>
          <Path d="M-4.7 2V-8M4.7 2V-8" stroke={p.accentDark} strokeWidth={1.4} />
          <Rect x={-5.8} y={-11} width={11.6} height={3.2} rx={0.6} fill={p.accent} />
          {[-4.4, -1.5, 1.4].map((x) => (
            <Rect key={x} x={x} y={-10.4} width={1.45} height={1} fill="#FFFFFF" />
          ))}
          {[-2.95, -0.05, 2.85].map((x) => (
            <Rect key={x} x={x} y={-9.4} width={1.45} height={1} fill="#FFFFFF" />
          ))}
        </>
      ),
    },
  ],
  orbit: {
    // La pista de caminata, con su línea blanca.
    back: (p) => <Path d={orbitArc('back')} fill="none" stroke={p.accent} strokeWidth={4.6} strokeLinecap="round" opacity={0.5} />,
    front: (p) => (
      <>
        <Path d={orbitArc('front')} fill="none" stroke={p.accent} strokeWidth={5} strokeLinecap="round" />
        <Path d={orbitArc('front')} fill="none" stroke="#FFFFFF" strokeWidth={0.7} strokeDasharray="3 2.6" />
      </>
    ),
  },
};
