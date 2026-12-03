import { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, onOrbit, orbitArc, type PlanetDesign } from './design';

const TICKS = Array.from({ length: 12 }, (_, i) => i / 12);
/** Las marcas delante del planeta (como en `onOrbit`); las demás, también la de t = 0, van detrás. */
const inFront = (t: number) => t > 0 && t < 0.5;

/** Torre del Tiempo: la torre del reloj y el reloj de arena; su anillo es la esfera de un reloj. */
export const tiempo: PlanetDesign = {
  grass: '#93CB86',
  land: [crown(), blob(38, 66, 18, 13, [1, 0.95, 1.1, 1, 0.9, 1.05, 1, 0.92]), blob(68, 76, 12, 8, [1, 1.1, 0.9, 1, 1.05, 0.95])],
  surface: (p) => (
    <>
      <Circle cx={38} cy={66} r={7} fill={p.wall} />
      <Circle cx={38} cy={66} r={5} fill={p.leaf} />
      {TICKS.map((t, i) => (
        <Circle key={t} cx={38 + Math.cos(t * Math.PI * 2) * 4.2} cy={66 + Math.sin(t * Math.PI * 2) * 4.2} r={0.75} fill={p.flags[i % p.flags.length]} />
      ))}
      <Path d="M38 66V62.6M38 66L40.6 67.4" stroke={p.line} strokeWidth={0.8} strokeLinecap="round" />
      <Ellipse cx={68} cy={76} rx={4.4} ry={2.2} fill={p.rock} />
      <Path d="M68 76L71 73.4" stroke={p.accentDark} strokeWidth={0.9} strokeLinecap="round" />
      {grove([[26, 58, 2.2], [52, 60, 2.2], [56, 80, 2], [64, 40, 2.2], [34, 38, 2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    {
      // Torre con reloj.
      at: -6,
      height: 23,
      outline: 'M-4.6 2V-14.5H-5.6L0-23L5.6-14.5H4.6V2Z',
      draw: (p) => (
        <>
          <Rect x={-4.6} y={-14.5} width={9.2} height={16.5} fill={p.wall} />
          <Rect x={1.8} y={-14.5} width={2.8} height={16.5} fill={p.line} opacity={0.08} />
          <Path d="M-5.6-14.5L0-23L5.6-14.5Z" fill={p.accent} />
          <Rect x={-5.6} y={-15.6} width={11.2} height={1.8} fill={p.accentDark} />
          <Circle cx={0} cy={-9} r={3.3} fill="#FFFFFF" stroke={p.accentDark} strokeWidth={0.9} />
          <Path d="M0-9V-11.3M0-9H1.7" stroke={p.line} strokeWidth={0.8} strokeLinecap="round" />
          <Rect x={-1.3} y={-3.2} width={2.6} height={5.2} rx={1.3} fill={p.trunk} />
        </>
      ),
    },
    {
      // Reloj de arena gigante.
      at: 34,
      height: 10.6,
      outline: 'M-3.8 2V0.6H-3.2L-0.6-4.6L-3.2-9.4H-3.8V-10.6H3.8V-9.4H3.2L0.6-4.6L3.2 0.6H3.8V2Z',
      draw: (p) => (
        <>
          <Path d="M-3.2 0.6L-0.6-4.6L-3.2-9.4H3.2L0.6-4.6L3.2 0.6Z" fill={p.glass} />
          <Path d="M-2.4 0.6L0-2.2L2.4 0.6Z" fill={p.sand} />
          <Path d="M-1.7-8.2H1.7L0-6Z" fill={p.sand} />
          <Rect x={-3.8} y={0.6} width={7.6} height={1.4} rx={0.4} fill={p.accentDark} />
          <Rect x={-3.8} y={-10.6} width={7.6} height={1.4} rx={0.4} fill={p.accentDark} />
        </>
      ),
    },
  ],
  orbit: {
    // Esfera de reloj con sus doce marcas.
    back: (p) => (
      <>
        <Path d={orbitArc('back')} fill="none" stroke={p.accentLight} strokeWidth={3} opacity={0.55} />
        {TICKS.filter((t) => !inFront(t)).map((t) => {
          const [x, y] = onOrbit(t);
          return <Circle key={t} cx={x} cy={y} r={0.9} fill={p.accentDark} opacity={0.5} />;
        })}
      </>
    ),
    front: (p) => (
      <>
        <Path d={orbitArc('front')} fill="none" stroke={p.accentLight} strokeWidth={3.4} />
        {TICKS.filter(inFront).map((t) => {
          const [x, y] = onOrbit(t);
          return <Circle key={t} cx={x} cy={y} r={t === 0.25 ? 1.6 : 1} fill={t === 0.25 ? p.gold : p.accentDark} />;
        })}
      </>
    ),
  },
};
