import type { LetterDrawing } from '@mundoazul/shared';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { colors } from '../../theme';
import { FoodIcon, type FoodId } from './food';

/*
 * Los dibujos de las palabras clave del Reino de las Letras, con la misma mano que los alimentos
 * (trazo de tinta grueso y redondeado, colores planos). Son decorativos: la palabra la dicen la voz
 * y la etiqueta de quien los usa.
 */

const INK = colors.ink;
const o = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const brillo = (d: string, c = '#FFFFFF', w = 4) => <Path d={d} stroke={c} strokeWidth={w} strokeLinecap="round" fill="none" opacity={0.7} />;
const PIEL = '#E8B48A';

/** Los que ya existen entre los alimentos del mercado. */
const COMIDA = {
  agua: 'agua',
  papa: 'papa',
  tomate: 'tomate',
  pollo: 'pollo',
  leche: 'leche',
  aji: 'aji-amarillo',
  huevo: 'huevos',
  queso: 'queso-fresco',
  quinua: 'quinua',
  cebolla: 'cebolla',
  arroz: 'arroz',
  fruta: 'fruta',
  platano: 'platano',
  choclo: 'choclo',
} as const satisfies Partial<Record<LetterDrawing, FoodId>>;
type Propio = Exclude<LetterDrawing, keyof typeof COMIDA>;

export function DibujoLetra({ id, size = 96 }: { id: LetterDrawing; size?: number }) {
  if (id in COMIDA) return <FoodIcon id={COMIDA[id as keyof typeof COMIDA]} size={size} />;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {PROPIOS[id as Propio]}
      </Svg>
    </View>
  );
}

const PROPIOS: Record<Propio, ReactNode> = {
  estrella: (
    <>
      <Path d="M32 8 L38.4 24.2 L55.6 25.4 L42.3 36.4 L46.6 53.2 L32 43.9 L17.4 53.2 L21.7 36.4 L8.4 25.4 L25.6 24.2 Z" fill="#FFC53D" {...o} />
      {brillo('M24 29 L28 27.5', '#FFF1B8', 3)}
    </>
  ),
  isla: (
    <>
      <Ellipse cx={32} cy={51} rx={28} ry={8} fill="#5BB8F0" {...o} />
      <Path d="M11 50 Q17 37 32 37 Q47 37 53 50 Z" fill="#F2D38B" {...o} />
      <Path d="M29.5 39 Q32.5 28 28.5 17 L32.5 16 Q36.5 28 34.5 39 Z" fill="#A86E3A" {...o} />
      <Path d="M31 17 Q22 8 11 14 Q22 13 31 19 Z" fill="#3E9E4A" {...o} />
      <Path d="M31 17 Q40 6 53 12 Q41 12 32 19 Z" fill="#4BB257" {...o} />
      <Path d="M31 17 Q24 21 20 30 Q28 24 32 19 Z" fill="#4BB257" {...o} />
      <Path d="M32 17 Q41 20 45 29 Q37 23 32 19 Z" fill="#3E9E4A" {...o} />
      <Circle cx={29} cy={20} r={2.6} fill="#7A4E2D" {...o} strokeWidth={2} />
      {brillo('M18 47 Q22 42 28 41', '#FFF1C9', 3)}
    </>
  ),
  ojo: (
    <>
      <Path d="M5 32 Q32 7 59 32 Q32 57 5 32 Z" fill="#FFFFFF" {...o} />
      <Circle cx={32} cy={32} r={11.5} fill="#7A4E2D" {...o} />
      <Circle cx={32} cy={32} r={5} fill={INK} />
      <Circle cx={36} cy={28} r={2.6} fill="#FFFFFF" />
    </>
  ),
  uvas: (
    <>
      <Path d="M33 17 Q33 10 38 6" fill="none" {...o} />
      <Path d="M35 12 Q45 3 54 9 Q47 18 35 12 Z" fill="#5DAA48" {...o} />
      {[
        [20, 24], [32, 23], [44, 24],
        [26, 35], [38, 35],
        [32, 46],
      ].map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r={7} fill="#7B4FC0" {...o} />
      ))}
      {brillo('M17 22 Q18 19 21 18', '#C9B5F2', 2.5)}
      {brillo('M23 33 Q24 30 27 29', '#C9B5F2', 2.5)}
      {brillo('M29 44 Q30 41 33 40', '#C9B5F2', 2.5)}
    </>
  ),
  mama: (
    <>
      <Circle cx={32} cy={9} r={5.5} fill="#5B4A44" {...o} />
      <Path d="M11 60 Q13 41 32 41 Q51 41 53 60 Z" fill="#C23A6B" {...o} />
      <Path d="M24 41 L32 52 L40 41" fill="none" stroke="#F6E7C8" strokeWidth={3} strokeLinecap="round" />
      <Circle cx={32} cy={26} r={13} fill={PIEL} {...o} />
      <Path d="M19 25 Q19 12 32 12 Q45 12 45 25 Q41 17 32 17 Q23 17 19 25 Z" fill="#8E8A8A" {...o} />
      <Circle cx={27.5} cy={27} r={1.8} fill={INK} />
      <Circle cx={36.5} cy={27} r={1.8} fill={INK} />
      <Path d="M28 32.5 Q32 35.5 36 32.5" fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx={24} cy={31} r={2} fill="#F0907E" opacity={0.6} />
      <Circle cx={40} cy={31} r={2} fill="#F0907E" opacity={0.6} />
      <Circle cx={19.5} cy={30} r={1.8} fill="#FFC53D" stroke={INK} strokeWidth={1.2} />
    </>
  ),
  sopa: (
    <>
      <Path d="M22 24 Q19 19 22 14 Q25 9 22 5 M32 22 Q29 17 32 12 Q35 7 32 3 M42 24 Q39 19 42 14 Q45 9 42 5" fill="none" stroke="#9AA6BF" strokeWidth={3} strokeLinecap="round" />
      <Path d="M7 32 H57 Q55 53 32 55 Q9 53 7 32 Z" fill="#C8643B" {...o} />
      <Ellipse cx={32} cy={32} rx={25} ry={5.5} fill="#F2B233" {...o} />
      <Circle cx={24} cy={32} r={2.2} fill="#E8643C" />
      <Circle cx={34} cy={31} r={2.2} fill="#3E9E4A" />
      <Circle cx={42} cy={33} r={2} fill="#FFF1C9" />
      <Path d="M14 43 H50" stroke="#E9A07A" strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  lupa: (
    <>
      <Path d="M37.5 41.5 L41.5 37.5 L56.5 52.5 Q58 56.5 54 57.5 Q51.5 57.5 50.5 56 Z" fill="#A86E3A" {...o} />
      <Circle cx={26} cy={26} r={18} fill="#F2B233" {...o} />
      <Circle cx={26} cy={26} r={12.5} fill="#DCEBFF" {...o} />
      {brillo('M19 23 Q20 18 25 17', '#FFFFFF', 3.5)}
    </>
  ),
  mano: (
    <>
      <Rect x={20} y={10} width={7.5} height={26} rx={3.75} fill={PIEL} {...o} />
      <Rect x={28.5} y={5} width={7.5} height={30} rx={3.75} fill={PIEL} {...o} />
      <Rect x={37} y={7} width={7.5} height={28} rx={3.75} fill={PIEL} {...o} />
      <Rect x={45.5} y={13} width={7} height={22} rx={3.5} fill={PIEL} {...o} />
      <Path d="M18 34 Q18 29 24 29 H48 Q53 29 53 34 V44 Q53 59 38 59 H30 Q18 59 18 46 Z" fill={PIEL} {...o} />
      <Path d="M19 43 Q11 37 8 29 Q7 24 11 23.5 Q14.5 23 16.5 28 L22 35" fill={PIEL} {...o} />
      <Path d="M24 29 V36 M32.25 29 V36 M40.75 29 V36" stroke={PIEL} strokeWidth={4} />
    </>
  ),
  dado: (
    <>
      <Rect x={9} y={9} width={46} height={46} rx={10} fill="#FFFFFF" {...o} />
      {[
        [21, 21], [43, 21], [32, 32], [21, 43], [43, 43],
      ].map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r={4} fill={INK} />
      ))}
      {brillo('M15 26 Q15 17 22 15', '#DCE3EE', 3)}
    </>
  ),
  casa: (
    <>
      <Rect x={41} y={13} width={7} height={13} fill="#C2461F" {...o} />
      <Rect x={14} y={30} width={36} height={27} fill="#F6E7C8" {...o} />
      <Path d="M7 33 L32 10 L57 33 Z" fill="#C2461F" {...o} />
      <Rect x={27} y={41} width={10} height={16} rx={2} fill="#8A5A2B" {...o} />
      <Rect x={17.5} y={37} width={7} height={7} rx={1} fill="#8FD3FF" {...o} strokeWidth={2.5} />
      <Rect x={39.5} y={37} width={7} height={7} rx={1} fill="#8FD3FF" {...o} strokeWidth={2.5} />
    </>
  ),
  radio: (
    <>
      <Path d="M43 21 L53 6" fill="none" {...o} />
      <Circle cx={53} cy={6} r={2.5} fill={INK} />
      <Rect x={7} y={20} width={50} height={35} rx={8} fill="#B5733A" {...o} />
      <Circle cx={24} cy={38} r={10.5} fill="#F6E7C8" {...o} />
      <Path d="M17 34 H31 M15.5 38 H32.5 M17 42 H31" stroke="#C9A27A" strokeWidth={2.2} strokeLinecap="round" />
      <Rect x={38} y={27} width={14} height={9} rx={2} fill="#FFF4D1" {...o} strokeWidth={2.5} />
      <Path d="M44 29 V34" stroke="#E5484D" strokeWidth={2} strokeLinecap="round" />
      <Circle cx={41.5} cy={45} r={3.2} fill={INK} />
      <Circle cx={49.5} cy={45} r={3.2} fill={INK} />
    </>
  ),
  boca: (
    <>
      <Path d="M6 32 Q32 30 58 32 Q48 49 32 49 Q16 49 6 32 Z" fill="#E5687A" {...o} />
      <Path d="M6 32 Q16 19 26 23 Q32 26 38 23 Q48 19 58 32 Q32 30 6 32 Z" fill="#D9475B" {...o} />
      {brillo('M22 41 Q30 44 38 42', '#FFD1D8', 3)}
    </>
  ),
  foto: (
    <>
      <Rect x={10} y={8} width={44} height={49} rx={3} fill="#FFFFFF" {...o} transform="rotate(-6 32 32)" />
      <Rect x={15.5} y={13} width={33} height={30} fill="#8FD3FF" transform="rotate(-6 32 32)" />
      <Path d="M15.5 43 L26 29 L33 37 L39 31 L48.5 43 Z" fill="#3E9E4A" transform="rotate(-6 32 32)" />
      <Circle cx={41} cy={20} r={4} fill="#FFC53D" transform="rotate(-6 32 32)" />
      <Rect x={15.5} y={13} width={33} height={30} fill="none" {...o} strokeWidth={2.5} transform="rotate(-6 32 32)" />
    </>
  ),
  gato: (
    <>
      <Path d="M44 55 Q60 53 54 37" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <Path d="M44 55 Q60 53 54 37" fill="none" stroke="#F2A43A" strokeWidth={4} strokeLinecap="round" />
      <Path d="M18 59 Q13 41 22 33 H42 Q51 41 46 59 Z" fill="#F2A43A" {...o} />
      <Path d="M20 20 L21 5 L30 13 Z M44 20 L43 5 L34 13 Z" fill="#F2A43A" {...o} />
      <Circle cx={32} cy={24} r={13.5} fill="#F2A43A" {...o} />
      <Path d="M28 12 L29 16 M32 11 V15.5 M36 12 L35 16" stroke="#C26F1A" strokeWidth={2.2} strokeLinecap="round" />
      <Ellipse cx={27} cy={23} rx={2} ry={3} fill={INK} />
      <Ellipse cx={37} cy={23} rx={2} ry={3} fill={INK} />
      <Path d="M30.3 28 H33.7 L32 30.2 Z" fill="#E5687A" stroke="#E5687A" strokeWidth={1} strokeLinejoin="round" />
      <Path d="M16 27 L24 28.5 M16 32 L24 31 M48 27 L40 28.5 M48 32 L40 31" stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
    </>
  ),
  pina: (
    <>
      <Path d="M32 24 L23 6 L30 14 L32 2 L34 14 L41 6 Z" fill="#3E9E4A" {...o} />
      <Path d="M30 24 Q20 15 15 17 Q23 19 30 26 Z M34 24 Q44 15 49 17 Q41 19 34 26 Z" fill="#4BB257" {...o} />
      <Ellipse cx={32} cy={41} rx={15.5} ry={18} fill="#F2B233" {...o} />
      <Path d="M22 31 L26 35 L30 31 L34 35 L38 31 L42 35 M20 40 L24 44 L28 40 L32 44 L36 40 L40 44 L44 40 M22 49 L26 53 L30 49 L34 53 L38 49 L42 53" fill="none" stroke="#C98F12" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  vaso: (
    <>
      <Path d="M15 9 H49 L44.5 56 Q44 59 41 59 H23 Q20 59 19.5 56 Z" fill="#EEF6FF" {...o} />
      <Path d="M17.2 27 H46.8 L44.5 55.5 Q44 57.5 41 57.5 H23 Q20 57.5 19.5 55.5 Z" fill="#8FD3FF" />
      <Path d="M17.2 27 H46.8" stroke="#4A9BF2" strokeWidth={2.5} strokeLinecap="round" />
      <Path d="M15 9 H49 L44.5 56 Q44 59 41 59 H23 Q20 59 19.5 56 Z" fill="none" {...o} />
      {brillo('M22 15 L24.5 49', '#FFFFFF', 3.5)}
    </>
  ),
  llave: (
    <>
      <Rect x={44} y={34} width={5} height={9} rx={1} fill="#F2B233" {...o} strokeWidth={2.5} />
      <Rect x={51} y={34} width={5} height={7} rx={1} fill="#F2B233" {...o} strokeWidth={2.5} />
      <Rect x={28} y={28.5} width={30} height={7} rx={3} fill="#F2B233" {...o} />
      <Circle cx={19} cy={32} r={13} fill="#F2B233" {...o} />
      <Circle cx={19} cy={32} r={5} fill="#FFFFFF" {...o} />
      {brillo('M11 28 Q12 23 17 21.5', '#FFF1B8', 3)}
    </>
  ),
  yuca: (
    <>
      <Path d="M10 30 Q22 22 38 22 Q52 22 60 14 Q55 28 40 34 Q26 39 12 38 Z" fill="#9A6233" {...o} />
      <Path d="M6 46 Q14 34 32 34 Q48 34 58 26 Q54 40 36 48 Q20 54 8 52 Z" fill="#8A5A2B" {...o} />
      <Ellipse cx={8.5} cy={49} rx={4.5} ry={5} fill="#FFF4D1" {...o} transform="rotate(20 8.5 49)" />
      <Path d="M24 38 Q26 42 24 46 M38 36 Q40 40 38 44 M26 25 Q28 29 26 32" fill="none" stroke="#5E3B1C" strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  zapato: (
    <>
      <Path d="M5 46 H59 Q59 53 54 53 H10 Q5 53 5 46 Z" fill="#3A2A20" {...o} />
      <Path d="M6 44 Q6 36 14 36 Q22 36 28 30 L34 21 Q41 21 43 26 L45 32 Q53 34 58 40 Q60 46 56 47 H8 Q6 47 6 44 Z" fill="#8A5A2B" {...o} />
      <Path d="M30 28 L37 30 M27.5 32 L34.5 34.5" stroke="#F6E7C8" strokeWidth={2.4} strokeLinecap="round" />
      {brillo('M12 40 Q18 39 22 36', '#C9935B', 3)}
    </>
  ),
  gente: (
    <>
      <Path d="M3 58 Q3 37 16 37 Q29 37 29 58 Z" fill="#3B6FD8" {...o} />
      <Circle cx={16} cy={25} r={8.5} fill="#C98A5B" {...o} />
      <Path d="M35 58 Q35 37 48 37 Q61 37 61 58 Z" fill="#2E9E5B" {...o} />
      <Circle cx={48} cy={25} r={8.5} fill={PIEL} {...o} />
      <Path d="M39.5 23 Q40 15 48 15 Q56 15 56.5 23 Q52 19 48 19 Q44 19 39.5 23 Z" fill="#E9E2D0" {...o} strokeWidth={2.5} />
      <Path d="M15 61 Q15 41 32 41 Q49 41 49 61 Z" fill="#E8643C" {...o} />
      <Circle cx={32} cy={29} r={10.5} fill="#D9A57A" {...o} />
      <Path d="M21.5 27 Q22 17 32 17 Q42 17 42.5 27 Q38 22 32 22 Q26 22 21.5 27 Z" fill="#3A2A20" {...o} strokeWidth={2.5} />
    </>
  ),
  balanza: (
    <>
      <Path d="M17 30 Q16 21 23 20 Q30 20 29 28 Q28 33 22 33 Q17 33 17 30 Z" fill="#D2A464" {...o} strokeWidth={2.5} />
      <Path d="M35 29 Q34 20 42 20 Q48 21 47 28 Q46 33 40 33 Q35 33 35 29 Z" fill="#C79A5A" {...o} strokeWidth={2.5} />
      <Path d="M26 25 Q25 16 32 15 Q39 16 38 25 Q37 30 32 30 Q26 30 26 25 Z" fill="#D9AE70" {...o} strokeWidth={2.5} />
      <Path d="M6 33 H58 Q56 41 32 41 Q8 41 6 33 Z" fill="#C9D2E0" {...o} />
      <Rect x={10} y={41} width={44} height={16} rx={4} fill="#DCE3EE" {...o} />
      <Rect x={23} y={45} width={18} height={8} rx={2} fill="#2E9E5B" {...o} strokeWidth={2.5} />
      <Path d="M27 49 H37" stroke="#DDF7E7" strokeWidth={2.4} strokeLinecap="round" />
    </>
  ),
  taxi: (
    <>
      <Rect x={25} y={12} width={14} height={8} rx={2} fill="#FFF4D1" {...o} />
      <Path d="M6 44 V36 Q6 32 10 31 L18 22 Q20 20 24 20 H40 Q44 20 46 22 L54 31 Q58 32 58 36 V44 Q58 46 56 46 H8 Q6 46 6 44 Z" fill="#FFC53D" {...o} />
      <Path d="M20.5 24 H30.5 V31 H14.5 Z M33.5 24 H43.5 L49.5 31 H33.5 Z" fill="#8FD3FF" {...o} strokeWidth={2.5} />
      <Path d="M8 38 H56" stroke={INK} strokeWidth={3} strokeDasharray="4 4" />
      <Circle cx={18} cy={46} r={6.5} fill={INK} />
      <Circle cx={46} cy={46} r={6.5} fill={INK} />
      <Circle cx={18} cy={46} r={2.6} fill="#C9D2E0" />
      <Circle cx={46} cy={46} r={2.6} fill="#C9D2E0" />
    </>
  ),
  celular: (
    <>
      <Rect x={17} y={5} width={30} height={54} rx={7} fill="#1D4ED8" {...o} />
      <Rect x={21} y={12} width={22} height={38} rx={2.5} fill="#DCEBFF" />
      <Path d="M23.5 31 Q32 23.5 40.5 31 M26.8 35 Q32 30.5 37.2 35" fill="none" stroke="#1D4ED8" strokeWidth={2.8} strokeLinecap="round" />
      <Circle cx={32} cy={39} r={2.4} fill="#1D4ED8" />
      <Path d="M28 54.5 H36" stroke="#DCEBFF" strokeWidth={2.4} strokeLinecap="round" />
    </>
  ),
  plato: (
    <>
      <Path d="M24 22 Q21 17 24 12 M32 20 Q29 15 32 10 M40 22 Q37 17 40 12" fill="none" stroke="#9AA6BF" strokeWidth={3} strokeLinecap="round" />
      <Ellipse cx={32} cy={41} rx={28} ry={13} fill="#FFFFFF" {...o} />
      <Ellipse cx={32} cy={41} rx={20} ry={8.5} fill="#F2F4F8" stroke="#C9D2E0" strokeWidth={2} />
      <Path d="M15 39 Q19 28 32 28 Q45 28 49 39 Q41 45 32 45 Q23 45 15 39 Z" fill="#C8643B" {...o} />
      <Circle cx={25} cy={35} r={3} fill="#F2B233" />
      <Circle cx={36} cy={33} r={3} fill="#F2B233" />
      <Circle cx={31} cy={39} r={2} fill="#3E9E4A" />
      <Circle cx={41} cy={38} r={2} fill="#3E9E4A" />
    </>
  ),
};
