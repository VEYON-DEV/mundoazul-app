import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors } from '../../theme';

/*
 * Alimentos del mercado peruano dibujados a mano en SVG plano, con el mismo
 * trazo grueso y redondeado de los íconos (ui/icons.tsx). Son decorativos: quien
 * los usa pone el nombre (FOOD_NAME) en el texto o en accessibilityLabel.
 */

export const FOOD_IDS = [
  'papa',
  'choclo',
  'palta',
  'limon',
  'arroz',
  'pan',
  'leche',
  'huevos',
  'cebolla',
  'tomate',
  'platano',
  'queso-fresco',
  'aji-amarillo',
  'zanahoria',
  'manzana',
  'pollo',
  'pescado',
  'lechuga',
  'brocoli',
  'menestras',
  'quinua',
  'camote',
  'fruta',
  'agua',
  'gaseosa',
  'frituras',
  'dulces',
] as const;
export type FoodId = (typeof FOOD_IDS)[number];

export const FOOD_NAME: Record<FoodId, string> = {
  papa: 'Papa',
  choclo: 'Choclo',
  palta: 'Palta',
  limon: 'Limón',
  arroz: 'Arroz',
  pan: 'Pan',
  leche: 'Leche',
  huevos: 'Huevos',
  cebolla: 'Cebolla',
  tomate: 'Tomate',
  platano: 'Plátano',
  'queso-fresco': 'Queso fresco',
  'aji-amarillo': 'Ají amarillo',
  zanahoria: 'Zanahoria',
  manzana: 'Manzana',
  pollo: 'Pollo',
  pescado: 'Pescado',
  lechuga: 'Lechuga',
  brocoli: 'Brócoli',
  menestras: 'Menestras',
  quinua: 'Quinua',
  camote: 'Camote',
  fruta: 'Fruta',
  agua: 'Agua',
  gaseosa: 'Gaseosa',
  frituras: 'Frituras',
  dulces: 'Dulces',
};

const INK = colors.ink;
/** Contorno común a todos los alimentos. */
const o = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
/** Brillo suave (sin contorno). */
const shine = (d: string, color = '#FFFFFF', width = 4) => (
  <Path d={d} stroke={color} strokeWidth={width} strokeLinecap="round" fill="none" opacity={0.7} />
);

export function FoodIcon({ id, size = 64 }: { id: FoodId; size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {glyph(id)}
      </Svg>
    </View>
  );
}

/** Tazón (arroz, menestras, quinua) con lo que lleva encima. */
function bowl(color: string, band: string, top: ReactNode, moundColor: string) {
  return (
    <>
      <Path d="M10 34 Q12 17 32 16 Q52 17 54 34 Z" fill={moundColor} {...o} />
      {top}
      <Path d="M7 33 H57 Q55 53 32 55 Q9 53 7 33 Z" fill={color} {...o} />
      <Path d="M13 42 H51" stroke={band} strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

const RICE = [
  [21, 27, -30],
  [29, 22, 20],
  [39, 24, -15],
  [27, 30, 40],
  [36, 29, -40],
  [45, 30, 10],
  [17, 31, 0],
  [33, 26, 70],
] as const;

const BEANS = [
  [21, 28, -20, '#C98A4B'],
  [30, 23, 15, '#E9D9A6'],
  [40, 26, -35, '#C98A4B'],
  [26, 31, 30, '#7A4A2A'],
  [36, 31, 0, '#E9D9A6'],
  [46, 31, 20, '#7A4A2A'],
  [16, 32, 10, '#E9D9A6'],
  [33, 19, -10, '#C98A4B'],
] as const;

const QUINOA = [
  [18, 30], [22, 26], [26, 22], [30, 27], [34, 21], [38, 25], [42, 29], [46, 31],
  [24, 31], [32, 31], [40, 32], [28, 19], [36, 17], [44, 24], [20, 33], [48, 33],
] as const;

function glyph(id: FoodId) {
  switch (id) {
    case 'papa':
      return (
        <>
          <Path d="M12 36 Q10 22 24 17 Q38 12 49 20 Q57 27 53 39 Q48 51 32 51 Q15 50 12 36 Z" fill="#D2A464" {...o} />
          {shine('M19 28 Q22 22 29 20', '#F1D49A')}
          <Circle cx={24} cy={35} r={1.9} fill="#8A6234" />
          <Circle cx={39} cy={27} r={1.9} fill="#8A6234" />
          <Circle cx={43} cy={40} r={1.9} fill="#8A6234" />
          <Circle cx={31} cy={44} r={1.7} fill="#8A6234" />
        </>
      );
    case 'choclo':
      return (
        <>
          <Path d="M32 5 Q45 7 45 27 Q45 44 32 50 Q19 44 19 27 Q19 7 32 5 Z" fill="#F0D77E" {...o} />
          {[12, 18, 24, 30, 36, 42].map((y) =>
            (y === 12 ? [28, 36] : [25.5, 32, 38.5]).map((x) => (
              <Circle key={`${x}-${y}`} cx={x} cy={y} r={2.8} fill="#FFF3C4" stroke="#C9A548" strokeWidth={1} />
            )),
          )}
          <Path d="M32 59 Q15 55 9 36 Q13 28 18 31 Q22 47 32 51 Z" fill="#7CBF5A" {...o} />
          <Path d="M32 59 Q49 55 55 36 Q51 28 46 31 Q42 47 32 51 Z" fill="#69AE4A" {...o} />
        </>
      );
    case 'palta':
      return (
        <>
          <Path d="M32 6 Q42 6 44 20 Q54 30 52 42 Q50 58 32 58 Q14 58 12 42 Q10 30 20 20 Q22 6 32 6 Z" fill="#3F7D3A" {...o} />
          <Path d="M32 12 Q38.5 12 39.5 22.5 Q47.5 31 46.5 42 Q45 53 32 53 Q19 53 17.5 42 Q16.5 31 24.5 22.5 Q25.5 12 32 12 Z" fill="#D3E98F" />
          <Circle cx={32} cy={40} r={8.5} fill="#9A6233" {...o} />
          {shine('M28 37 Q29 34 32 33', '#D6A274', 3)}
        </>
      );
    case 'limon':
      return (
        <>
          <Path d="M30 18 Q22 6 35 5 Q40 13 30 18 Z" fill="#3E8E3A" {...o} />
          <Circle cx={32} cy={36} r={19} fill="#86C84E" {...o} />
          <Path d="M50 33 Q54 34 52 38" fill="none" {...o} />
          {shine('M21 32 Q23 25 30 22', '#D5F0B5')}
        </>
      );
    case 'arroz':
      return bowl(
        '#5B8FD8',
        '#BFD6F6',
        RICE.map(([x, y, r], i) => <Ellipse key={i} cx={x} cy={y} rx={2.8} ry={1.4} fill="#D3DAE8" transform={`rotate(${r} ${x} ${y})`} />),
        '#FFFFFF',
      );
    case 'pan':
      return (
        <>
          <Path d="M8 40 Q8 20 32 18 Q56 20 56 40 Q56 48 48 48 H16 Q8 48 8 40 Z" fill="#E3A65A" {...o} />
          <Path d="M22 25 Q26 31 23 38 M32 23 Q36 30 33 38 M42 25 Q46 31 43 38" stroke="#B9752F" strokeWidth={3} strokeLinecap="round" fill="none" />
          {shine('M14 35 Q15 27 21 23', '#F6CF8F')}
        </>
      );
    case 'leche':
      return (
        <>
          <Rect x={26} y={4} width={12} height={6} rx={1.5} fill="#FFFFFF" {...o} />
          <Path d="M18 22 L24 10 H40 L46 22 Z" fill="#DCE8FF" {...o} />
          <Rect x={18} y={22} width={28} height={35} rx={2} fill="#FFFFFF" {...o} />
          <Rect x={20} y={30} width={24} height={15} fill="#3B82F6" />
          <Path d="M32 32.5 Q36.5 38 36.5 40 A4.5 4.5 0 0 1 27.5 40 Q27.5 38 32 32.5 Z" fill="#FFFFFF" />
        </>
      );
    case 'huevos':
      return (
        <>
          <Path d="M24 13 Q36 13 38 33 Q38 51 24 51 Q10 51 10 33 Q12 13 24 13 Z" fill="#EFCFA8" {...o} />
          {shine('M16 30 Q17 23 21 20', '#FFF3E3', 3.5)}
          <Path d="M43 20 Q54 20 56 38 Q56 55 43 55 Q30 55 30 38 Q32 20 43 20 Z" fill="#FBEAD3" {...o} />
          {shine('M36 36 Q37 29 40 26', '#FFFFFF', 3.5)}
        </>
      );
    case 'cebolla':
      return (
        <>
          <Path d="M32 12 Q31 6 34 3" stroke="#5FA24A" strokeWidth={3.5} strokeLinecap="round" fill="none" />
          <Path d="M28 54 L26 59 M32 55 V60 M36 54 L38 59" stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <Path d="M32 12 Q34 20 44 25 Q55 32 51 44 Q47 55 32 55 Q17 55 13 44 Q9 32 20 25 Q30 20 32 12 Z" fill="#B5477E" {...o} />
          <Path d="M32 18 Q23 30 26 52 M32 18 Q41 30 38 52" stroke="#E6A3C7" strokeWidth={2.5} fill="none" strokeLinecap="round" />
        </>
      );
    case 'tomate':
      return (
        <>
          <Circle cx={32} cy={37} r={20} fill="#E5483B" {...o} />
          <Path d="M32 22 V13" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
          <Path
            d="M32 22 L25 16 L28 23 L20 24 L28 26 L26 32 L32 27 L38 32 L36 26 L44 24 L36 23 L39 16 Z"
            fill="#3E9A45"
            stroke={INK}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Ellipse cx={21} cy={37} rx={3.5} ry={6} fill="#FFFFFF" opacity={0.45} transform="rotate(20 21 37)" />
        </>
      );
    case 'platano':
      return (
        <>
          <G transform="translate(7 -4)">
            <Path d="M16 14 Q8 44 40 52 Q50 54 54 50 Q52 46 46 46 Q24 42 22 14 Z" fill="#EDBB2D" {...o} />
          </G>
          <Path d="M16 14 Q8 44 40 52 Q50 54 54 50 Q52 46 46 46 Q24 42 22 14 Z" fill="#F7D24A" {...o} />
          <Path d="M15 15 L15 8 Q19 6 23 9 L22 15 Z" fill="#7A5A2E" {...o} />
          {shine('M16 26 Q17 38 26 45', '#FFF0A8', 3)}
        </>
      );
    case 'queso-fresco':
      return (
        <>
          <Path d="M8 30 V42 Q8 52 32 52 Q56 52 56 42 V30 Z" fill="#EFE5CC" {...o} />
          <Ellipse cx={32} cy={30} rx={24} ry={10} fill="#FFFBF0" {...o} />
          <Circle cx={24} cy={29} r={1.5} fill="#E3D6B4" />
          <Circle cx={37} cy={33} r={1.5} fill="#E3D6B4" />
          <Circle cx={43} cy={27} r={1.5} fill="#E3D6B4" />
          <Circle cx={30} cy={25} r={1.5} fill="#E3D6B4" />
          {shine('M12 40 Q14 46 22 48', '#FFFFFF', 3)}
        </>
      );
    case 'aji-amarillo':
      return (
        <>
          <Path d="M19 15 Q17 8 23 5" stroke="#4E9A3E" strokeWidth={4} strokeLinecap="round" fill="none" />
          <Path d="M20 16 Q12 20 16 28 Q24 44 46 56 Q53 59 54 54 Q52 42 38 26 Q30 16 20 16 Z" fill="#F5A623" {...o} />
          <Path d="M13 21 Q15 13 25 15 Q23 21 13 21 Z" fill="#4E9A3E" {...o} />
          {shine('M24 27 Q32 39 43 47', '#FFD27A', 3)}
        </>
      );
    case 'zanahoria':
      return (
        <>
          <Path d="M43 20 Q41 8 49 3 Q53 12 47 22 Z" fill="#58AE4A" {...o} />
          <Path d="M47 24 Q55 14 61 17 Q58 25 49 27 Z" fill="#4C9C40" {...o} />
          <Path d="M38 16 L50 28 Q34 48 16 56 Q9 59 8 54 Q14 36 38 16 Z" fill="#F28C28" {...o} />
          <Path d="M26 34 L31 37 M20 44 L24 46 M34 26 L38 30" stroke="#C4661A" strokeWidth={2.5} strokeLinecap="round" />
        </>
      );
    case 'manzana':
      return (
        <>
          <Path d="M32 20 Q31 12 35 7" stroke={INK} strokeWidth={3.5} strokeLinecap="round" fill="none" />
          <Path d="M35 12 Q42 4 50 8 Q44 16 35 12 Z" fill="#4FA84A" {...o} />
          <Path d="M32 20 Q20 12 12 24 Q6 38 16 50 Q24 58 32 54 Q40 58 48 50 Q58 38 52 24 Q44 12 32 20 Z" fill="#D93A44" {...o} />
          {shine('M17 31 Q19 24 25 23', '#F7A5AB')}
        </>
      );
    case 'pollo':
      return (
        <>
          {/* Hueso: primero el contorno grueso y encima el relleno. */}
          <Circle cx={10} cy={47} r={6.5} fill={INK} />
          <Circle cx={17} cy={54} r={6.5} fill={INK} />
          <Path d="M26 38 L14 50" stroke={INK} strokeWidth={10} strokeLinecap="round" />
          <Circle cx={10} cy={47} r={5} fill="#F6EFDF" />
          <Circle cx={17} cy={54} r={5} fill="#F6EFDF" />
          <Path d="M26 38 L14 50" stroke="#F6EFDF" strokeWidth={5} strokeLinecap="round" />
          <Path d="M30 10 Q46 8 52 22 Q56 36 42 42 Q33 46 26 39 Q16 29 21 19 Q24 11 30 10 Z" fill="#D9893A" {...o} />
          {shine('M27 19 Q32 14 40 15', '#F2B66E')}
        </>
      );
    case 'pescado':
      return (
        <>
          <Path d="M27 22 Q31 13 39 21" fill="#5F97CC" {...o} />
          <Path d="M44 32 L58 20 Q55 32 58 44 Z" fill="#5F97CC" {...o} />
          <Path d="M6 32 Q20 16 38 22 Q48 26 48 32 Q48 38 38 42 Q20 48 6 32 Z" fill="#86B8E3" {...o} />
          <Path d="M13 36 Q25 44 40 39" stroke="#D6E9F8" strokeWidth={3} strokeLinecap="round" fill="none" />
          <Path d="M21 24 Q25 32 21 40" stroke={INK} strokeWidth={2.5} strokeLinecap="round" fill="none" />
          <Circle cx={14} cy={30} r={3.2} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
          <Circle cx={14} cy={30} r={1.4} fill={INK} />
        </>
      );
    case 'lechuga':
      return (
        <>
          <Path
            d="M32 10 Q40 6 46 12 Q55 12 55 22 Q61 30 55 38 Q57 49 46 51 Q40 59 32 55 Q24 59 18 51 Q7 49 9 38 Q3 30 9 22 Q9 12 18 12 Q24 6 32 10 Z"
            fill="#7DC25A"
            {...o}
          />
          <Path d="M32 18 Q44 22 44 34 Q44 47 32 50 Q20 47 20 34 Q20 22 32 18 Z" fill="#B8E07E" stroke="#5E9E3F" strokeWidth={2} />
          <Path d="M32 23 V47 M32 31 L26 27 M32 37 L38 33 M32 43 L26 39" stroke="#6FA84C" strokeWidth={2} strokeLinecap="round" />
        </>
      );
    case 'brocoli':
      return (
        <>
          <Path d="M27 36 L23 57 H41 L37 36 Z" fill="#9BCF6E" {...o} />
          <Circle cx={19} cy={30} r={11} fill="#2F8A3E" {...o} />
          <Circle cx={45} cy={30} r={11} fill="#2F8A3E" {...o} />
          <Circle cx={32} cy={20} r={13} fill="#37964A" {...o} />
          <Circle cx={32} cy={35} r={11} fill="#2F8A3E" {...o} />
          <Circle cx={27} cy={17} r={2} fill="#5DB86B" />
          <Circle cx={36} cy={23} r={2} fill="#5DB86B" />
          <Circle cx={17} cy={28} r={2} fill="#5DB86B" />
          <Circle cx={46} cy={27} r={2} fill="#5DB86B" />
          <Circle cx={30} cy={34} r={2} fill="#5DB86B" />
        </>
      );
    case 'menestras':
      return bowl(
        '#C8673A',
        '#E89A6E',
        BEANS.map(([x, y, r, c], i) => (
          <Ellipse key={i} cx={x} cy={y} rx={3.6} ry={2.3} fill={c} stroke="#5A3418" strokeWidth={1.2} transform={`rotate(${r} ${x} ${y})`} />
        )),
        '#9A5F2E',
      );
    case 'quinua':
      return bowl(
        '#3F9C7E',
        '#9ED6C0',
        QUINOA.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={1.4} fill={i % 5 === 0 ? '#B04A3A' : '#C9A86A'} />),
        '#EEE0B8',
      );
    case 'camote':
      return (
        <>
          <Path d="M7 36 L2 38 M55 31 L61 28" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
          <Path d="M6 36 Q10 23 28 21 Q46 19 56 29 Q60 35 54 39 Q44 46 28 45 Q10 45 6 36 Z" fill="#B24C6E" {...o} />
          <Path d="M19 28 Q21 31 19 34 M33 25 Q35 28 33 31" stroke="#8A3352" strokeWidth={2.5} strokeLinecap="round" fill="none" />
          <Circle cx={45} cy={46} r={12} fill="#F7A24A" {...o} />
          <Circle cx={45} cy={46} r={7} fill="#FBC27A" />
        </>
      );
    case 'fruta':
      return (
        <>
          <Path d="M10 27 Q30 7 52 22 Q50 27 45 26 Q30 17 14 31 Z" fill="#F7D24A" {...o} />
          <Circle cx={22} cy={36} r={11} fill="#F59E2A" {...o} />
          <Path d="M41 25 Q41 21 44 19" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />
          <Circle cx={41} cy={36} r={11} fill="#D93A44" {...o} />
          {shine('M36 32 Q37 29 40 28', '#F7A5AB', 3)}
          {shine('M17 33 Q18 30 21 29', '#FFD08A', 3)}
          <Path d="M6 40 H58 Q56 57 32 58 Q8 57 6 40 Z" fill="#E9C77B" {...o} />
        </>
      );
    case 'agua':
      return (
        <>
          <Path d="M15 8 H49 L44 57 H20 Z" fill="#EEF7FF" />
          <Path d="M18 24 Q25 21 32 24 Q39 27 46 24 L43.8 55.5 H20.2 Z" fill="#79C6F0" />
          <Path d="M22 33 Q26 31 30 33 M34 42 Q38 40 42 42" stroke="#B9E3F8" strokeWidth={2.5} strokeLinecap="round" fill="none" />
          <Path d="M15 8 H49 L44 57 H20 Z" fill="none" {...o} />
          {shine('M21 14 L24 48', '#FFFFFF', 3)}
        </>
      );
    case 'gaseosa':
      return (
        <>
          <Path d="M27 6 H37 V13 Q45 19 45 30 V54 Q45 59 40 59 H24 Q19 59 19 54 V30 Q19 19 27 13 Z" fill="#4A2418" {...o} />
          <Rect x={26} y={2} width={12} height={6} rx={1.5} fill="#E5483B" {...o} />
          <Rect x={21} y={33} width={22} height={13} fill="#E5483B" />
          <Path d="M24 41 Q28 36 32 39.5 Q36 43 40 38" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" fill="none" />
          <Circle cx={30} cy={24} r={1.6} fill="#FFFFFF" opacity={0.7} />
          <Circle cx={35} cy={20} r={1.2} fill="#FFFFFF" opacity={0.7} />
          <Circle cx={33} cy={52} r={1.5} fill="#FFFFFF" opacity={0.7} />
          <Circle cx={27} cy={50} r={1} fill="#FFFFFF" opacity={0.7} />
        </>
      );
    case 'frituras':
      return (
        <>
          {(
            [
              [19, 14, -12],
              [26, 8, -4],
              [33, 11, 6],
              [40, 15, 14],
              [29, 17, 0],
              [37, 20, -8],
            ] as const
          ).map(([x, y, r], i) => (
            <Rect key={i} x={x} y={y} width={6} height={26} rx={1.5} fill={i % 2 ? '#F2B731' : '#F7C948'} stroke={INK} strokeWidth={2.5} transform={`rotate(${r} ${x + 3} ${y + 13})`} />
          ))}
          <Path d="M14 28 H50 L45 58 H19 Z" fill="#E5483B" {...o} />
          <Path d="M17 35 H47" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" opacity={0.7} />
        </>
      );
    case 'dulces':
      return (
        <>
          <Path d="M20 32 L6 20 Q4 32 6 44 Z" fill="#F7A8C8" {...o} />
          <Path d="M44 32 L58 20 Q60 32 58 44 Z" fill="#F7A8C8" {...o} />
          <Ellipse cx={32} cy={32} rx={15} ry={13} fill="#E8578F" {...o} />
          <Path d="M25 22 Q31 32 25 42 M34 20 Q40 32 34 44" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.8} />
        </>
      );
  }
}
