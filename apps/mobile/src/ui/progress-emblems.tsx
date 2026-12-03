import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/*
 * Emblemas de lo que juntas en MundoAzul: la Energía Azul (un cristal que
 * brilla; es la que ganas y gastas en la tienda) y los días seguidos (una hoja
 * de calendario marcada). Son decorativos: el número y su nombre
 * siempre van en texto al lado.
 */

function Emblem({ size, children }: { size: number; children: ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {children}
      </Svg>
    </View>
  );
}

/** Destello de cuatro puntas. */
function sparkle(x: number, y: number, r: number): string {
  return `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
}

const GEM = 'M32 5L49 22L45 46L32 59L19 46L15 22Z';

/** Cristal de Energía Azul: facetas en azules, luz por dentro y dos destellos. */
export function EnergyGem({ size = 32 }: { size?: number }) {
  return (
    <Emblem size={size}>
      <Path d="M32 5L15 22L32 27Z" fill="#E0EDFF" />
      <Path d="M32 5L49 22L32 27Z" fill="#93C5FD" />
      <Path d="M15 22L32 27V46H19Z" fill="#60A5FA" />
      <Path d="M49 22L32 27V46H45Z" fill="#2563EB" />
      <Path d="M19 46H32V59Z" fill="#3B82F6" />
      <Path d="M45 46H32V59Z" fill="#1D4ED8" />
      <Path d="M22 22L32 12" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" opacity={0.85} />
      <Circle cx={27} cy={33} r={4} fill="#FFFFFF" opacity={0.35} />
      <Path d={GEM} fill="none" stroke="#1E3A8A" strokeWidth={2.6} strokeLinejoin="round" />
      <Path d={sparkle(53, 10, 6)} fill="#DBEAFE" stroke="#1E3A8A" strokeWidth={1.2} strokeLinejoin="round" />
      <Path d={sparkle(11, 50, 4)} fill="#DBEAFE" stroke="#1E3A8A" strokeWidth={1} strokeLinejoin="round" />
    </Emblem>
  );
}

/** Hoja de calendario con el día marcado: los días que vienes seguidos. */
export function StreakCalendar({ size = 32 }: { size?: number }) {
  return (
    <Emblem size={size}>
      <Rect x={9} y={12} width={46} height={44} rx={9} fill="#FFFFFF" stroke="#0E2A5C" strokeWidth={2.4} />
      <Path d="M9 21Q9 12 18 12H46Q55 12 55 21V25H9Z" fill="#E8643C" stroke="#0E2A5C" strokeWidth={2.4} strokeLinejoin="round" />
      <Rect x={19} y={6} width={5} height={11} rx={2.5} fill="#0E2A5C" />
      <Rect x={40} y={6} width={5} height={11} rx={2.5} fill="#0E2A5C" />
      <Path d="M21 39L28.5 46.5L43 32" fill="none" stroke="#1D4ED8" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={18} cy={51} r={1.8} fill="#F59E0B" />
      <Circle cx={25} cy={51} r={1.8} fill="#F59E0B" />
      <Circle cx={32} cy={51} r={1.8} fill="#F59E0B" />
    </Emblem>
  );
}
