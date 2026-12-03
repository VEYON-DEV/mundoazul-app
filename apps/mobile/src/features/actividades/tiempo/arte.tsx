import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { colors } from '../../../theme';

/*
 * Dibujos de la Torre del Tiempo, con el mismo trazo de los íconos y los
 * alimentos: la medicina, el sol de la mañana y de la tarde, la luna, la cita
 * médica, la torta de cumpleaños y el corazón de los aniversarios. Cada clase de
 * cita tiene el suyo: estetoscopio, tubo de análisis, diente, ojo y calendario.
 * Son decorativos.
 */

export type ArteTiempoId =
  | 'medicina'
  | 'manana'
  | 'tarde'
  | 'noche'
  | 'cita'
  | 'torta'
  | 'corazon'
  | 'estetoscopio'
  | 'analisis'
  | 'diente'
  | 'ojo'
  | 'calendario';

const INK = colors.ink;
const AZUL = '#6F8CF2';
const ROJO = '#E5483B';
const TUBO = 'M18 8 V24 Q18 36 28 36 Q38 36 38 24 V8 M28 36 V44 Q28 56 40 55 Q47 54 47 49';
const o = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** Rayos alrededor de un centro. */
function rayos(cx: number, cy: number, r1: number, r2: number, desde = 0, hasta = 360, n = 8) {
  const paso = (hasta - desde) / (hasta - desde === 360 ? n : n - 1);
  return Array.from({ length: n }, (_, i) => {
    const a = ((desde + paso * i) * Math.PI) / 180;
    const p = (r: number) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy - Math.sin(a) * r).toFixed(1)}`;
    return `M${p(r1)} L${p(r2)}`;
  }).join(' ');
}

export function ArteTiempo({ id, size = 48 }: { id: ArteTiempoId; size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {dibujo(id)}
      </Svg>
    </View>
  );
}

function dibujo(id: ArteTiempoId) {
  switch (id) {
    case 'medicina':
      return (
        <>
          <G transform="rotate(-35 30 28)">
            <Path d="M30 18 H20 A10 10 0 0 0 20 38 H30 Z" fill="#F28AB0" {...o} />
            <Path d="M30 18 H40 A10 10 0 0 1 40 38 H30 Z" fill="#FFFFFF" {...o} />
            <Path d="M17 23 H26" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" opacity={0.8} />
          </G>
          <Circle cx={46} cy={47} r={10} fill="#DCE8FF" {...o} />
          <Path d="M39 47 H53" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
        </>
      );
    case 'manana':
      return (
        <>
          <Path d={rayos(32, 32, 19, 27)} stroke="#F2A81D" strokeWidth={4} strokeLinecap="round" />
          <Circle cx={32} cy={32} r={13} fill="#FCD34D" {...o} />
          <Path d="M26 28 Q28 24 32 23" stroke="#FFF1B8" strokeWidth={3} strokeLinecap="round" fill="none" />
        </>
      );
    case 'tarde':
      return (
        <>
          <Path d={rayos(32, 44, 20, 27, 15, 165, 5)} stroke="#EE7F2D" strokeWidth={4} strokeLinecap="round" />
          <Path d="M16 44 A16 16 0 0 1 48 44 Z" fill="#F9A23B" {...o} />
          <Path d="M8 44 H56 M16 52 H48" fill="none" {...o} />
        </>
      );
    case 'noche':
      return (
        <>
          <Path d="M38 10 A22 22 0 1 0 54 42 A17 17 0 0 1 38 10 Z" fill="#FDE68A" {...o} />
          <Path d="M50 12 L51.5 16 L55.5 17.5 L51.5 19 L50 23 L48.5 19 L44.5 17.5 L48.5 16 Z" fill="#FFFFFF" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <Circle cx={57} cy={30} r={2} fill={INK} />
        </>
      );
    case 'cita':
      return (
        <>
          <Rect x={12} y={10} width={40} height={48} rx={6} fill="#DCE8FF" {...o} />
          <Rect x={23} y={5} width={18} height={10} rx={3} fill="#5A66D6" {...o} />
          <Path d="M28 26 H36 V32 H42 V40 H36 V46 H28 V40 H22 V32 H28 Z" fill="#E5483B" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        </>
      );
    case 'torta':
      return (
        <>
          <Path d="M32 8 Q36 12 32 16 Q28 12 32 8 Z" fill="#F9A23B" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <Rect x={29.5} y={16} width={5} height={12} rx={1.5} fill="#8BC4F0" stroke={INK} strokeWidth={2} />
          <Rect x={10} y={28} width={44} height={28} rx={5} fill="#F7C9A0" {...o} />
          <Path d="M10 34 Q10 28 16 28 H48 Q54 28 54 34 V36 Q50 42 46 36 Q42 42 38 36 Q34 42 30 36 Q26 42 22 36 Q18 42 14 36 Q12 40 10 36 Z" fill="#F28AB0" {...o} />
          <Path d="M10 48 H54" stroke="#E3A06C" strokeWidth={3} />
        </>
      );
    case 'corazon':
      return (
        <>
          <Path d="M32 55 C12 43 6 31 12 20 C17 12 28 13 32 21 C36 13 47 12 52 20 C58 31 52 43 32 55 Z" fill="#F28AB0" {...o} />
          <Path d="M17 24 Q19 19 24 18" stroke="#FFD3E4" strokeWidth={3.5} strokeLinecap="round" fill="none" />
        </>
      );
    case 'estetoscopio':
      return (
        <>
          {/* La manguera: contorno oscuro y, encima, el azul. */}
          <Path d={TUBO} fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
          <Path d={TUBO} fill="none" stroke={AZUL} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={18} cy={7} r={3.5} fill={INK} />
          <Circle cx={38} cy={7} r={3.5} fill={INK} />
          <Circle cx={47} cy={42} r={8} fill="#DCE8FF" {...o} />
          <Circle cx={47} cy={42} r={3.5} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
        </>
      );
    case 'analisis':
      return (
        <G transform="rotate(30 32 32)">
          <Path d="M25 16 V47 A7 7 0 0 0 39 47 V16 Z" fill="#FFFFFF" {...o} />
          <Path d="M27 31 V47 A5 5 0 0 0 37 47 V31 Z" fill={ROJO} />
          <Path d="M30 35 V45" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" opacity={0.7} />
          <Path d="M25 16 V47 A7 7 0 0 0 39 47 V16" fill="none" {...o} />
          <Rect x={21} y={8} width={22} height={9} rx={3} fill={ROJO} {...o} />
        </G>
      );
    case 'diente':
      return (
        <>
          <Path
            d="M20 15 C14 15 11 21 12 28 C13 35 16 38 17 45 C18 52 20 56 24 56 C28 56 28 46 32 46 C36 46 36 56 40 56 C44 56 46 52 47 45 C48 38 51 35 52 28 C53 21 50 15 44 15 C39 15 37 18 32 18 C27 18 25 15 20 15 Z"
            fill="#FFFFFF"
            {...o}
          />
          <Path d="M18 25 Q18 20 23 20" stroke="#BFD3FF" strokeWidth={3} strokeLinecap="round" fill="none" />
          <Path d="M51 4 L49 10 M59 9 L53 12" stroke={AZUL} strokeWidth={3} strokeLinecap="round" />
        </>
      );
    case 'ojo':
      return (
        <>
          <Path d="M32 5 V11 M19 8 L22 13 M45 8 L42 13" stroke={AZUL} strokeWidth={3} strokeLinecap="round" />
          <Path d="M5 34 Q32 8 59 34 Q32 60 5 34 Z" fill="#FFFFFF" {...o} />
          <Circle cx={32} cy={34} r={11} fill={AZUL} {...o} />
          <Circle cx={32} cy={34} r={5} fill={INK} />
          <Circle cx={35.5} cy={30.5} r={2.2} fill="#FFFFFF" />
        </>
      );
    case 'calendario':
      return (
        <>
          <Rect x={9} y={13} width={46} height={44} rx={6} fill="#FFFFFF" {...o} />
          <Path d="M9 19 A6 6 0 0 1 15 13 H49 A6 6 0 0 1 55 19 V25 H9 Z" fill="#5A66D6" {...o} />
          <Rect x={18} y={7} width={6} height={11} rx={3} fill="#FFFFFF" {...o} />
          <Rect x={40} y={7} width={6} height={11} rx={3} fill="#FFFFFF" {...o} />
          {[16, 28.5, 41].flatMap((x) =>
            [31, 43].map((y) => <Rect key={`${x}-${y}`} x={x} y={y} width={7} height={7} rx={1.5} fill={x === 41 && y === 43 ? ROJO : '#8FB0F5'} />),
          )}
        </>
      );
  }
}
