import type { IslandId } from '@mundoazul/shared';
import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { prefersReducedMotion } from '../lib/feedback';
import { colors } from '../theme';
import { Icon } from './icons';
import { PLANETS } from './planets';
import { CX, CY, ORBIT, palette, R, stand, summit } from './planets/design';
import { deepen, lighten } from './planets/tint';

export { deepen, lighten } from './planets/tint';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Cuánto se ve desde arriba cada paralelo (0 = de canto, 1 = desde el polo). */
const TILT = 0.26;
const BOTTOM = CY + R;

/**
 * El planeta de una isla, con la silueta de su lugar principal (cada isla el
 * suyo) y su propio anillo. Despierta desde abajo con el avance real: lo
 * alcanzado se ve vivo y lo que falta, monumentos incluidos, queda bajo una
 * neblina dormida; al 100 % despierta hasta la cima. Dormido (`locked`) es gris
 * y lleva un candado. Solo es el dibujo: quien lo usa dice en texto el
 * porcentaje. Es SVG liviano, sin lienzo 3D; con movimiento reducido el
 * avance cambia de una vez.
 */
export function MiniPlanet({
  island,
  color,
  percent,
  from,
  size,
  locked = false,
}: {
  island: IslandId;
  color: string;
  percent: number;
  from?: number;
  size: number;
  locked?: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const design = PLANETS[island];
  const top = summit(design);
  const target = locked ? 0 : Math.max(0, Math.min(100, percent));
  const shown = useSharedValue(locked ? 0 : (from ?? target));
  useEffect(() => {
    shown.value = prefersReducedMotion() ? target : withTiming(target, { duration: 1200, easing: Easing.out(Easing.cubic) });
  }, [target, shown]);
  // El borde de lo despierto: el paralelo a esa altura, curvo como sobre una esfera (plano sobre los monumentos).
  const veil = useAnimatedProps(() => {
    const y = BOTTOM - ((BOTTOM - top) * shown.value) / 100;
    const rx = Math.sqrt(Math.max(0, R * R - (y - CY) * (y - CY)));
    return { d: `M0 0H100V${y}H${CX + rx}A${rx} ${rx * TILT} 0 0 1 ${CX - rx} ${y}H0Z` };
  });
  const edge = useAnimatedProps(() => {
    const y = BOTTOM - ((BOTTOM - top) * shown.value) / 100;
    const rx = Math.sqrt(Math.max(0, R * R - (y - CY) * (y - CY)));
    return { d: `M${CX + rx} ${y}A${rx} ${rx * TILT} 0 0 1 ${CX - rx} ${y}`, opacity: shown.value > 1 && shown.value < 99 && rx > 1 ? 1 : 0 };
  });

  const p = palette(color, design.grass, locked);
  const lock = Math.round(size * 0.36);
  const disk = `url(#${id}c)`;

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id={`${id}c`}>
            <Circle cx={CX} cy={CY} r={R} />
          </ClipPath>
          <ClipPath id={`${id}v`}>
            <Circle cx={CX} cy={CY} r={R} />
            {design.landmarks.map((l) => (
              <Path key={l.at} d={l.outline} transform={stand(l.at)} />
            ))}
          </ClipPath>
          <RadialGradient id={`${id}o`} cx="38%" cy="34%" r="70%">
            <Stop offset="0" stopColor={lighten(p.sea, 0.2)} />
            <Stop offset="0.5" stopColor={p.sea} />
            <Stop offset="1" stopColor={deepen(p.sea, 0.45)} />
          </RadialGradient>
          <RadialGradient id={`${id}s`} cx="35%" cy="30%" r="74%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.45} />
            <Stop offset="0.42" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="0.78" stopColor={colors.ink} stopOpacity={0.1} />
            <Stop offset="1" stopColor={colors.ink} stopOpacity={0.5} />
          </RadialGradient>
          <RadialGradient id={`${id}a`} cx="50%" cy="50%" r="50%">
            <Stop offset="0.8" stopColor={p.sea} stopOpacity={0.4} />
            <Stop offset="1" stopColor={p.sea} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Circle cx={CX} cy={CY} r={R + 7} fill={`url(#${id}a)`} />
        {design.orbit?.back ? <G transform={ORBIT}>{design.orbit.back(p)}</G> : null}
        <G clipPath={disk}>
          <Circle cx={CX} cy={CY} r={R} fill={`url(#${id}o)`} />
          {design.land.map((d) => (
            <Path key={`m${d}`} d={d} fill="none" stroke={lighten(p.sea, 0.3)} strokeWidth={5} opacity={0.45} />
          ))}
          {design.land.map((d) => (
            <Path key={`p${d}`} d={d} fill={p.sand} stroke={p.sand} strokeWidth={2.2} />
          ))}
          {design.land.map((d) => (
            <Path key={d} d={d} fill={p.grass} />
          ))}
          {design.surface(p)}
        </G>
        {design.landmarks.map((l) => (
          <G key={l.at} transform={stand(l.at)}>
            {l.draw(p)}
          </G>
        ))}
        <G clipPath={disk}>
          <Circle cx={CX} cy={CY} r={R} fill={`url(#${id}s)`} />
          <Ellipse cx={39} cy={41} rx={7} ry={3.6} fill="#FFFFFF" opacity={0.35} transform="rotate(-35 39 41)" />
        </G>
        <AnimatedPath clipPath={`url(#${id}v)`} fill="#E3E9F3" opacity={0.62} animatedProps={veil} />
        <G clipPath={disk}>
          {/* La suavidad va en el grupo: `edge` anima la opacidad del trazo y le ganaría. */}
          <G opacity={0.35}>
            <AnimatedPath fill="none" stroke={lighten(p.sea, 0.5)} strokeWidth={5} animatedProps={edge} />
          </G>
          <AnimatedPath fill="none" stroke="#FFFFFF" strokeWidth={1.8} animatedProps={edge} />
        </G>
        <Path d="M76.7 76.4A33 33 0 0 1 36.1 86.9" fill="none" stroke={lighten(p.sea, 0.6)} strokeWidth={1.5} strokeLinecap="round" opacity={0.7} />
        {design.orbit ? <G transform={ORBIT}>{design.orbit.front(p)}</G> : null}
      </Svg>
      {locked ? (
        <View style={[styles.lock, { width: lock, height: lock, borderRadius: lock / 2, top: (CY / 100) * size - lock / 2, left: (size - lock) / 2 }]}>
          <Icon name="candado" size={lock * 0.64} color={colors.ink2} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lock: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' },
});
