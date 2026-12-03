import { Circle, G, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, type Landmark, onOrbit, orbitAngle, orbitArc, type PlanetDesign } from './design';

function tower(at: number, w: number, h: number): Landmark {
  const x = -w / 2;
  return {
    at,
    height: h,
    outline: `M${x} 2V${-h}H${-x}V2Z`,
    draw: (p) => (
      <>
        <Rect x={x} y={-h} width={w} height={h + 2} fill={p.glass} />
        <Rect x={-x - w * 0.35} y={-h} width={w * 0.35} height={h + 2} fill={p.accent} opacity={0.22} />
        {Array.from({ length: Math.floor((h - 3) / 3) }, (_, i) => (
          <Path key={i} d={`M${x + 1} ${-h + 3.4 + i * 3}H${-x - 1}`} stroke={p.accent} strokeWidth={0.6} opacity={0.75} />
        ))}
        <Rect x={x - 0.3} y={-h - 0.4} width={w + 0.6} height={1.6} fill={p.accentDark} />
      </>
    ),
  };
}

const WIFI = [3.5, 6, 8.5] as const;
const SAT = onOrbit(0.12);

/** Ciudad Digital: edificios de vidrio y la antena con su wifi; un satélite en su órbita punteada. */
export const digital: PlanetDesign = {
  grass: '#B9E3EA',
  land: [crown(), blob(46, 66, 22, 14, [1, 0.92, 1.08, 1, 0.9, 1.1, 1, 0.95]), blob(74, 79, 8, 5, [1, 1.15, 0.9, 1, 1.1])],
  surface: (p) => (
    <>
      <Rect x={31} y={58} width={29} height={16} rx={4} fill={p.wall} />
      <Path d="M38 58V74M45.5 58V74M53 58V74M31 66H60" stroke={p.accentLight} strokeWidth={0.6} />
      <Rect x={40} y={61} width={11} height={6.4} rx={1.2} fill={p.accentDark} />
      <Rect x={41.2} y={62.2} width={8.6} height={4} rx={0.6} fill={p.accent} opacity={0.85} />
      {grove([[26, 62, 2], [64, 66, 2.2], [36, 36, 2], [66, 40, 2.2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    tower(-18, 6, 14),
    tower(-4, 7, 21),
    tower(10, 6, 15),
    {
      // Antena con ondas de wifi.
      at: 32,
      height: 22,
      outline: 'M-1 2V-12L-6.2-18.6A8.6 8.6 0 0 1 6.2-18.6L1-12V2Z',
      draw: (p) => (
        <>
          <Path d="M0 2V-12" stroke={p.accentDark} strokeWidth={1.6} />
          <Path d="M-1.4-1L1.4-4.4M1.4-1L-1.4-4.4M-1-6.4L1-9.4" stroke={p.accentDark} strokeWidth={0.6} />
          <Circle cx={0} cy={-12.6} r={1.6} fill={p.accent} />
          {WIFI.map((r, i) => (
            <Path
              key={r}
              d={`M${-0.707 * r} ${-12.6 - 0.707 * r}A${r} ${r} 0 0 1 ${0.707 * r} ${-12.6 - 0.707 * r}`}
              fill="none"
              stroke={p.accent}
              strokeWidth={1.3}
              strokeLinecap="round"
              opacity={1 - i * 0.2}
            />
          ))}
        </>
      ),
    },
  ],
  orbit: {
    // Órbita punteada con un satélite.
    back: (p) => <Path d={orbitArc('back')} fill="none" stroke={p.accentLight} strokeWidth={1.4} strokeDasharray="0.1 3.2" strokeLinecap="round" opacity={0.7} />,
    front: (p) => (
      <>
        <Path d={orbitArc('front')} fill="none" stroke={p.accentLight} strokeWidth={1.6} strokeDasharray="0.1 3.2" strokeLinecap="round" />
        <G transform={`translate(${SAT[0]} ${SAT[1]}) rotate(${orbitAngle(0.12) + 180})`}>
          <Rect x={-6.2} y={-1} width={4} height={2} fill={p.accent} />
          <Rect x={2.2} y={-1} width={4} height={2} fill={p.accent} />
          <Rect x={-1.7} y={-1.7} width={3.4} height={3.4} rx={0.6} fill={p.wall} stroke={p.accentDark} strokeWidth={0.5} />
        </G>
      </>
    ),
  },
};
