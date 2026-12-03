import type { Activity } from '@mundoazul/shared';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, type SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import * as THREE from 'three';
import { prefersReducedMotion } from '../../lib/feedback';
import { bajar, color, fuente, medida, mezcla, sombra, usePresion } from '../../ui/adn';
import { Icon } from '../../ui/icons';
import type { IslandRuntime } from '../../world/build-world';
import type { WorldController } from '../../world/controller';
import { ACTIVITY_ICON } from './activity-icons';

/*
 * Marcas de las estaciones sobre el 3D: una ficha con el ícono de cada actividad
 * (y el nombre de la elegida), flotando encima de su lugar en la isla. Siguen a la cámara
 * cuadro a cuadro (en el hilo de la interfaz) y nunca quedan tapadas por la
 * cabecera ni por el panel de abajo: si su lugar sale de la vista, esperan en
 * el borde con una flecha hacia donde está.
 */

/** x, y y visible (1/0) de cada estación, en puntos de pantalla. */
type PinLayout = number[];

const PIN_W = 156;
const PIN_H = 124;
const EDGE = 4;
/** Lo que ocupa una ficha sin letrero (58 + su punta), de ancho y de alto. */
const BADGE_W = 66;
const BADGE_H = 76;
/** Más que esto lejos de su lugar, la marca espera en el borde con una flecha hacia él. */
const NEAR = 28;

/** Proyecta las estaciones de la isla actual; se llama en cada cuadro del mundo. */
export function useStationPins(controller: WorldController, islands: readonly IslandRuntime[]) {
  const layout = useSharedValue<PinLayout>([]);
  const project = useMemo(() => {
    const v = new THREE.Vector3();
    let last: PinLayout = [];
    return (camera: THREE.Camera, size: { width: number; height: number }) => {
      const ui = controller.ui;
      const stations = ui.mode === 'dentro' && !ui.busy ? islands[ui.index]!.stations : [];
      camera.updateMatrixWorld();
      const next: PinLayout = [];
      for (const st of stations) {
        v.copy(st.pin).project(camera);
        next.push((v.x + 1) * 0.5 * size.width, (1 - v.y) * 0.5 * size.height, v.z < 1 ? 1 : 0);
      }
      // Solo cruza al hilo de la interfaz si algo se movió.
      if (next.length === last.length && next.every((n, i) => Math.abs(n - last[i]!) < 0.75)) return;
      last = next;
      layout.value = next;
    };
  }, [controller, islands, layout]);
  return { layout, project };
}

interface Props {
  layout: SharedValue<PinLayout>;
  activities: readonly Activity[];
  selected: number | null;
  done: ReadonlySet<string>;
  /** Desafíos de hoy que faltan: llevan una estrellita dorada. */
  pending: ReadonlySet<string>;
  color: string;
  /** Franja libre entre la cabecera y el panel de abajo. */
  band: { top: number; bottom: number };
  width: number;
  onSelect: (index: number) => void;
}

export function StationPins({ layout, activities, selected, done, pending, color: tinte, band, width, onSelect }: Props) {
  // La elegida se dibuja al final para quedar encima.
  const order = activities.map((_, i) => i).sort((a, b) => Number(a === selected) - Number(b === selected));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {order.map((i) => (
        <Pin
          key={activities[i]!.id}
          index={i}
          activity={activities[i]!}
          on={i === selected}
          done={done.has(activities[i]!.id)}
          today={pending.has(activities[i]!.id)}
          tinte={tinte}
          layout={layout}
          band={band}
          width={width}
          onPress={() => onSelect(i)}
        />
      ))}
    </View>
  );
}

/**
 * Dónde va la punta de la marca `i` (x, y), ya dentro de la franja libre, y si
 * quedó esperando en un borde porque su lugar no se ve; null si está detrás.
 * `w` y `h` son lo que ocupa la marca sobre su punta: la elegida lleva su
 * letrero (más ancha y alta) y las demás solo su ficha.
 */
function spot(at: PinLayout, i: number, width: number, top: number, bottom: number, w: number, h: number): [number, number, boolean] | null {
  'worklet';
  if (at[i * 3 + 2] !== 1) return null;
  const rawX = at[i * 3]!;
  const rawY = at[i * 3 + 1]!;
  const x = Math.min(width - w / 2 - EDGE, Math.max(w / 2 + EDGE, rawX));
  // Hasta medir el panel de abajo, solo se limita por arriba.
  const floor = bottom > top + h ? bottom : Number.MAX_VALUE;
  const y = Math.min(floor, Math.max(top + h, rawY));
  return [x, y, Math.abs(x - rawX) > NEAR || Math.abs(y - rawY) > NEAR];
}

/**
 * Una marca con el ADN: una ficha blanca con el ícono de la actividad y su canto del color de
 * la isla. La elegida se llena de color, flota despacito y muestra su nombre encima; las demás
 * no llevan letrero (el nombre está en la tarjeta de abajo y en el lector de pantalla), así la
 * isla no se llena de carteles.
 */
function Pin({
  index,
  activity,
  on,
  done,
  today,
  tinte,
  layout,
  band,
  width,
  onPress,
}: {
  index: number;
  activity: Activity;
  on: boolean;
  done: boolean;
  today: boolean;
  tinte: string;
  onPress: () => void;
} & Pick<Props, 'layout' | 'band' | 'width'>) {
  const { top, bottom } = band;
  const w = on ? PIN_W : BADGE_W;
  const h = on ? PIN_H : BADGE_H;
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.92 });
  const place = useAnimatedStyle(() => {
    const p = spot(layout.value, index, width, top, bottom, w, h);
    if (!p) return { opacity: 0, transform: [{ translateX: -10000 }, { translateY: 0 }] };
    return { opacity: 1, transform: [{ translateX: p[0] - PIN_W / 2 }, { translateY: p[1] - PIN_H }] };
  }, [index, width, top, bottom, w, h]);
  // La elegida flota: sube y baja 4 dp, lento (quieta con «reducir movimiento»).
  const flota = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(flota);
    flota.value = on && !prefersReducedMotion() ? withRepeat(withTiming(1, { duration: 1100 }), -1, true) : withTiming(0, { duration: 180 });
  }, [on, flota]);
  const flotar = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * flota.value }] }));
  // Esperando en un borde, la punta de abajo no señala nada: en su lugar, una
  // flecha apunta hacia donde está la estación.
  const tip = useAnimatedStyle(() => ({ opacity: spot(layout.value, index, width, top, bottom, w, h)?.[2] ? 0 : 1 }), [index, width, top, bottom, w, h]);
  const toward = useAnimatedStyle(() => {
    const p = spot(layout.value, index, width, top, bottom, w, h);
    if (!p || !p[2]) return { opacity: 0, transform: [{ rotate: '0rad' }] };
    const angle = Math.atan2(layout.value[index * 3 + 1]! - p[1], layout.value[index * 3]! - p[0]);
    return { opacity: 1, transform: [{ rotate: `${angle}rad` }] };
  }, [index, width, top, bottom, w, h]);
  const canto = mezcla(tinte, -0.28);

  return (
    <Animated.View style={[styles.pin, place]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${activity.title}${done ? ', ya la hiciste hoy' : today ? ', desafío de hoy' : ''}`}
        accessibilityHint={on ? 'Elegida. Toca de nuevo para centrarla.' : 'Tu personaje camina hasta aquí.'}
        accessibilityState={{ selected: on }}
        hitSlop={8}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          alTocar();
          onPress();
        }}
      >
        <Animated.View style={[styles.press, flotar]}>
          {on ? (
            <Animated.View entering={bajar(0)} style={styles.label}>
              <Text style={styles.labelText} numberOfLines={2}>
                {activity.title}
              </Text>
            </Animated.View>
          ) : null}
          <Animated.View style={estilo}>
            <View style={[styles.badge, on ? [styles.badgeOn, { backgroundColor: tinte, borderBottomColor: canto }] : { borderBottomColor: canto }]}>
              <Animated.View style={[styles.toward, toward]} pointerEvents="none">
                <View style={[styles.arrow, { backgroundColor: tinte }]}>
                  <Icon name="derecha" size={16} color="#FFFFFF" />
                </View>
              </Animated.View>
              <Icon name={ACTIVITY_ICON[activity.id]} size={on ? 40 : 34} color={on ? '#FFFFFF' : tinte} fill={on ? 'rgba(255,255,255,0.3)' : '#FFFFFF'} />
              {done ? (
                <View style={[styles.corner, styles.done]}>
                  <Icon name="check" size={15} color="#FFFFFF" />
                </View>
              ) : today ? (
                <View style={[styles.corner, styles.today]} />
              ) : null}
            </View>
            <Animated.View style={[styles.tip, { borderTopColor: on ? canto : '#FFFFFF' }, tip]} />
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pin: { position: 'absolute', left: 0, top: 0, width: PIN_W, height: PIN_H, alignItems: 'center', justifyContent: 'flex-end' },
  press: { alignItems: 'center', gap: 6 },
  label: { maxWidth: PIN_W, paddingHorizontal: 12, paddingVertical: 5, borderRadius: medida.pildora, backgroundColor: color.tinta, ...sombra.suave },
  labelText: { fontFamily: fuente.titulo, fontSize: 16, lineHeight: 20, color: '#FFFFFF', textAlign: 'center' },
  badge: {
    width: 58,
    height: 58,
    borderRadius: 18,
    borderBottomWidth: 5,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...sombra.tarjeta,
  },
  badgeOn: { width: 68, height: 68, borderRadius: 22, borderWidth: 3, borderBottomWidth: 6, borderColor: '#FFFFFF' },
  corner: { position: 'absolute', right: -6, top: -6, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: color.ok },
  today: { backgroundColor: color.sol, width: 18, height: 18, borderRadius: 9, right: -3, top: -3 },
  tip: { alignSelf: 'center', width: 0, height: 0, marginTop: -1, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  // Gira alrededor del centro de la insignia; la flecha va en su borde derecho.
  toward: { position: 'absolute', width: 92, height: 92, left: '50%', top: '50%', marginLeft: -46, marginTop: -46, justifyContent: 'center', alignItems: 'flex-end' },
  arrow: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
