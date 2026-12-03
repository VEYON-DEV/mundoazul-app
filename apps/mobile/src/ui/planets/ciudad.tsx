import { Circle, Path, Rect } from 'react-native-svg';
import { blob, crown, grove, houseMark, type PlanetDesign } from './design';

/** Tu ciudad no tiene esfera: su planeta existe para que toda isla tenga uno. */
export const ciudad: PlanetDesign = {
  grass: '#7CCB5B',
  land: [crown(), blob(44, 66, 22, 14, [1, 0.95, 1.05, 1, 0.9, 1.1, 1, 0.95])],
  surface: (p) => (
    <>
      <Path d="M26 66H62M44 54V80" stroke={p.rock} strokeWidth={2} />
      <Circle cx={54} cy={72} r={3} fill={p.accentLight} />
      {grove([[32, 58, 2], [56, 58, 2], [34, 74, 2]], p.leafDark, p.leaf)}
    </>
  ),
  landmarks: [
    houseMark(-12),
    {
      // Iglesia de dos torres.
      at: 20,
      height: 13,
      outline: 'M-6 2V-11H-5.1V-13H-3.9V-11H-3V-6H3V-11H3.9V-13H5.1V-11H6V2Z',
      draw: (p) => (
        <>
          <Rect x={-4} y={-6} width={8} height={8} fill={p.gold} />
          <Rect x={-6} y={-11} width={3} height={13} fill={p.gold} />
          <Rect x={3} y={-11} width={3} height={13} fill={p.gold} />
          <Path d="M-6.2-11H-2.8M2.8-11H6.2M-4.2-6.2H4.2" stroke={p.wall} strokeWidth={0.8} />
          <Rect x={-5.1} y={-13} width={1.2} height={2} fill={p.wall} />
          <Rect x={3.9} y={-13} width={1.2} height={2} fill={p.wall} />
          <Rect x={-1.1} y={-2} width={2.2} height={4} fill={p.trunk} />
        </>
      ),
    },
  ],
};
