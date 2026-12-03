import { COLOR_FIELDS, LEVEL_FIELDS, rampAt, type Swatch } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { tap } from '../../lib/feedback';
import { colors, fonts, radius, type } from '../../theme';
import { Icon } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';
import type { ColorKey, LevelKey } from './editor-tabs';

/*
 * Las opciones de un grupo del estudio, puestas en el estante de muestras (la
 * repisa ya dice qué grupo es): tonos, niveles o piezas. Todo se acomoda al
 * ancho del estante y baja a otra fila cuando no cabe; nada se esconde de lado.
 */

/** Tonos sugeridos y una barra con todos los tonos intermedios. */
export function ColorOptions({ field, title, value, onPick }: { field: ColorKey; title: string; value: string; onPick: (v: string) => void }) {
  const { presets, ramp } = COLOR_FIELDS[field];
  const [mark, setMark] = useState<number | null>(null);
  const width = useRef(1);
  const pickAt = (x: number) => {
    const t = Math.max(0, Math.min(1, x / width.current));
    setMark(t);
    onPick(rampAt(ramp, t));
  };
  return (
    <View style={styles.block}>
      <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {Object.entries(presets as Record<string, Swatch>).map(([id, sw]) => {
          const on = value === sw.hex;
          return (
            <PressableScale
              key={id}
              scaleTo={0.88}
              accessibilityRole="radio"
              accessibilityLabel={sw.label}
              accessibilityState={{ checked: on }}
              onPress={() => {
                setMark(null);
                onPick(sw.hex);
              }}
              style={[styles.swatch, { backgroundColor: sw.hex }, on && styles.swatchOn]}
            >
              {/* Un poco de relieve: la muestra parece una ficha de pintura, no un cuadrito plano. */}
              <View pointerEvents="none" style={styles.swatchShine} />
              {on ? (
                <Animated.View entering={ZoomIn.springify().damping(9)} style={styles.swatchCheck}>
                  <Icon name="check" size={16} color={colors.paper} />
                </Animated.View>
              ) : null}
            </PressableScale>
          );
        })}
      </View>
      <Text style={styles.caption}>Más tonos</Text>
      <View
        style={styles.ramp}
        onLayout={(e: LayoutChangeEvent) => {
          width.current = Math.max(1, e.nativeEvent.layout.width);
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          tap();
          pickAt(e.nativeEvent.locationX);
        }}
        onResponderMove={(e) => pickAt(e.nativeEvent.locationX)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${title}: más tonos. Toca o desliza.`}
      >
        <LinearGradient colors={ramp as unknown as [string, string, ...string[]]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        {mark !== null ? <View pointerEvents="none" style={[styles.rampMark, { left: `${mark * 100}%` }]} /> : null}
      </View>
    </View>
  );
}

/**
 * Medida por niveles: «menos» y «más» grandes a los lados de lo elegido, y
 * debajo los cuadros que crecen, que también se tocan directo.
 */
export function LevelOptions({ field, title, value, onPick }: { field: LevelKey; title: string; value: number; onPick: (v: number) => void }) {
  const spec = LEVEL_FIELDS[field];
  const steps = Array.from({ length: spec.max - spec.min + 1 }, (_, i) => spec.min + i);
  const label = spec.labels[value - spec.min] ?? '';
  const step = (d: number) => onPick(Math.max(spec.min, Math.min(spec.max, value + d)));
  return (
    <View style={styles.block}>
      <View
        style={styles.stepper}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={title}
        accessibilityValue={{ text: label }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <StepButton icon="izquierda" label="Menos" disabled={value <= spec.min} onPress={() => step(-1)} />
        <Text style={styles.stepLabel} numberOfLines={2}>
          {label}
        </Text>
        <StepButton icon="derecha" label="Más" disabled={value >= spec.max} onPress={() => step(1)} />
      </View>
      <View style={styles.levels} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {steps.map((v, i) => {
          const on = v === value;
          const grow = 10 + (i / Math.max(1, steps.length - 1)) * 14;
          return (
            <PressableScale key={v} scaleTo={0.9} onPress={() => onPick(v)} style={[styles.level, on && styles.levelOn]}>
              <View style={[styles.levelBlock, { width: grow, height: grow }, on && { backgroundColor: colors.paper }]} />
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

function StepButton({ icon, label, disabled, onPress }: { icon: 'izquierda' | 'derecha'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <PressableScale scaleTo={0.9} disabled={disabled} onPress={onPress} accessibilityLabel={label} style={[styles.stepBtn, disabled && styles.off]}>
      <Icon name={icon} size={24} color={colors.azul} />
    </PressableScale>
  );
}

/**
 * Piezas con nombre (peinados, prendas…). Las que tienen muestra en 3D van en
 * una cuadrícula de fichas con la muestra y su nombre debajo; las demás, en
 * botones con su nombre que bajan de fila cuando no caben.
 */
export function ShapeOptions({
  title,
  labels,
  value,
  onPick,
  picture,
  columns = 3,
}: {
  title: string;
  labels: Readonly<Record<string, string>>;
  value: string;
  onPick: (id: string) => void;
  /** La muestra de cada opción, por su id, al tamaño pedido. */
  picture?: ((id: string, size: number) => ReactNode) | undefined;
  /** Fichas por fila (con muestra). */
  columns?: number;
}) {
  const [width, setWidth] = useState(0);
  const tile = width ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;
  return (
    <View
      style={picture ? styles.grid : styles.chips}
      accessibilityRole="radiogroup"
      accessibilityLabel={title}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {Object.entries(labels).map(([id, label]) => {
        const on = value === id;
        const check = on ? (
          <Animated.View entering={ZoomIn.springify().damping(9)} style={styles.tileCheck}>
            <Icon name="check" size={14} color={colors.paper} />
          </Animated.View>
        ) : null;
        if (picture) {
          if (!tile) return null;
          return (
            <PressableScale
              key={id}
              scaleTo={0.94}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              onPress={() => onPick(id)}
              style={[styles.tile, { width: tile }, on && styles.tileOn]}
            >
              {picture(id, tile - 10)}
              <Text style={[styles.tileText, on && { color: colors.azulHondo }]} numberOfLines={2} android_hyphenationFrequency="normal">
                {label}
              </Text>
              {check}
            </PressableScale>
          );
        }
        return (
          <PressableScale
            key={id}
            scaleTo={0.94}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            onPress={() => onPick(id)}
            style={[styles.chip, on && styles.chipOn]}
          >
            {on ? <Icon name="check" size={16} color={colors.azul} /> : null}
            <Text style={[styles.chipText, on && { color: colors.azulHondo }]}>{label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const GAP = 8;

const styles = StyleSheet.create({
  block: { gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  swatch: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: 'rgba(60,35,10,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  swatchShine: { position: 'absolute', top: 4, left: 7, width: 16, height: 10, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.35)' },
  swatchOn: { borderColor: colors.azul, borderWidth: 4, transform: [{ scale: 1.06 }] },
  swatchCheck: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.azul, alignItems: 'center', justifyContent: 'center' },
  caption: { ...type.kicker, color: '#6B4A2B' },
  ramp: { height: 48, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(60,35,10,0.15)' },
  rampMark: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    width: 10,
    marginLeft: -5,
    borderRadius: 5,
    borderWidth: 3,
    borderColor: colors.paper,
    backgroundColor: 'rgba(14,42,92,0.35)',
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: colors.azul,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.35 },
  stepLabel: { flex: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink, textAlign: 'center' },
  levels: { flexDirection: 'row', gap: 4 },
  level: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E8D9C2',
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelOn: { backgroundColor: colors.azul, borderColor: colors.azul },
  levelBlock: { borderRadius: 3, backgroundColor: '#D9C3A0' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  chip: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: '#E8D9C2',
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipOn: { borderColor: colors.azul, backgroundColor: colors.azulSuave },
  chipText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20, color: colors.ink, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: {
    paddingTop: 5,
    paddingBottom: 6,
    paddingHorizontal: 2,
    gap: 2,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#E8D9C2',
    backgroundColor: '#FFFDF8',
    alignItems: 'center',
  },
  tileOn: { borderColor: colors.azul, borderWidth: 3, backgroundColor: colors.azulSuave },
  tileText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 16, color: colors.ink, textAlign: 'center' },
  tileCheck: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.azul, alignItems: 'center', justifyContent: 'center' },
});
