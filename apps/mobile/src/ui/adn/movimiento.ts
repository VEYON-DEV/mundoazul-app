import { useCallback, useEffect } from 'react';
import {
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type WithSpringConfig,
} from 'react-native-reanimated';
import { prefersReducedMotion, tap } from '../../lib/feedback';

/*
 * Movimiento del ADN: todo entra con resorte suave y escalonado; nada rebota de más ni da vueltas.
 * Con «reducir movimiento» del sistema, las cosas solo aparecen (sin desplazarse).
 * Solo se animan transform y opacity, en el hilo de UI: fluido en gama baja.
 */

export const resorte = {
  /** Al presionar un botón: firme y corto. */
  presion: { damping: 16, stiffness: 420, mass: 0.6 } satisfies WithSpringConfig,
  /** Al entrar o cambiar de lugar: suave. */
  suave: { damping: 20, stiffness: 190, mass: 0.9 } satisfies WithSpringConfig,
  /** Para premios y celebraciones: con un poquito de rebote. */
  alegre: { damping: 11, stiffness: 170, mass: 0.8 } satisfies WithSpringConfig,
} as const;

/** Retraso entre elementos que entran uno tras otro (ms). */
export const ESCALON = 60;

/** Entrada de un elemento en la posición `orden` de la pantalla: sube y aparece. */
export function entrar(orden = 0) {
  if (prefersReducedMotion()) return FadeIn.duration(180);
  return FadeInDown.delay(Math.min(orden, 10) * ESCALON)
    .springify()
    .damping(resorte.suave.damping)
    .stiffness(resorte.suave.stiffness);
}

/** Entrada desde arriba (avisos y globitos). */
export function bajar(orden = 0) {
  if (prefersReducedMotion()) return FadeIn.duration(180);
  return FadeInUp.delay(orden * ESCALON).springify().damping(18).stiffness(220);
}

/** Hoja que sube desde abajo y su salida. */
export const subirHoja = () => (prefersReducedMotion() ? FadeIn.duration(160) : SlideInDown.springify().damping(22).stiffness(210));
export const bajarHoja = () => (prefersReducedMotion() ? FadeOut.duration(140) : SlideOutDown.duration(220));
export const aparecer = (ms = 200) => FadeIn.duration(ms);
export const desaparecer = (ms = 160) => FadeOut.duration(ms);

/**
 * Presión de botón «de verdad»: la cara se hunde `hundir` dp sobre su borde y se achica un poco.
 * Devuelve el estilo animado y los manejadores para un Pressable.
 */
export function usePresion({ hundir = 4, achicar = 0.98, vibrar = true } = {}) {
  const p = useSharedValue(0);
  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateY: p.value * hundir }, { scale: 1 - p.value * (1 - achicar) }],
  }));
  const onPressIn = useCallback(() => {
    p.value = withSpring(1, resorte.presion);
  }, [p]);
  const onPressOut = useCallback(() => {
    p.value = withSpring(0, resorte.presion);
  }, [p]);
  const alTocar = useCallback(() => {
    if (vibrar) tap();
  }, [vibrar]);
  return { estilo, onPressIn, onPressOut, alTocar, progreso: p };
}

/** Valor que sigue a un número con un resorte (para indicadores que se deslizan). */
export function useSeguir(destino: number) {
  const v = useSharedValue(destino);
  useEffect(() => {
    v.value = prefersReducedMotion() ? withTiming(destino, { duration: 0 }) : withSpring(destino, resorte.suave);
  }, [destino, v]);
  return v;
}
