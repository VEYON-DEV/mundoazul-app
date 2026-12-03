import { type AvatarConfig, type AvatarKey, COLOR_FIELDS, LEVEL_FIELDS, SHAPE_FIELDS } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { prefersReducedMotion } from '../../lib/feedback';
import { VoicePersonaPicker } from '../../lib/voice/VoicePersonaPicker';
import { color, fuente, medida, sombra, usePresion } from '../../ui/adn';
import { Icon } from '../../ui/icons';
import { type ColorKey, type Group, type GroupKey, groupTitle, type LevelKey, type ShapeKey, type Tab, TABS, VOICE_TAB } from './editor-tabs';
import { hasSample, OptionSample } from './garments';
import { ColorOptions, LevelOptions, ShapeOptions } from './option-groups';

/*
 * Las dos piezas de abajo del probador. La lámina blanca muestra todas las opciones de la parte
 * elegida, una debajo de otra y sin cajones: cada opción se elige con un toque. Debajo, la fila
 * de partes (Cara, Ojos, Cabello, Ropa…), cada una con su dibujo y su palabra; la elegida va
 * rellena de azul. Si no caben todas, las flechas de los costados muestran las demás.
 */

/** La lámina con las opciones de una parte. `group`: el grupo que hay que traer a la vista. */
export function PartSheet({
  tab,
  groups,
  group,
  config,
  onSet,
  onSurprise,
  maxHeight,
}: {
  tab: Tab;
  groups: readonly Group[];
  group: GroupKey | null;
  config: AvatarConfig;
  onSet: (key: AvatarKey, value: string | number) => void;
  /** En la ropa: vestir al azar (se puede deshacer). */
  onSurprise?: (() => void) | undefined;
  maxHeight: number;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const tops = useRef(new Map<GroupKey, number>());
  const pending = useRef<GroupKey | null>(group);
  useEffect(() => {
    pending.current = group;
    const y = group ? tops.current.get(group) : undefined;
    if (y !== undefined) {
      pending.current = null;
      scroll.current?.scrollTo({ y: Math.max(0, y - 6), animated: !prefersReducedMotion() });
    }
  }, [group, tab.id]);
  const several = groups.length > 1;
  return (
    <View style={[styles.lamina, { maxHeight }]}>
      <View style={styles.cabeza}>
        <Text style={styles.titulo} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {tab.label}
        </Text>
        {onSurprise ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Ropa al azar" accessibilityHint="Se puede deshacer" onPress={onSurprise} hitSlop={6} style={styles.azar}>
            <Icon name="dado" size={22} color={color.marca} />
            <Text style={styles.azarTexto}>Al azar</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView key={tab.id} ref={scroll} style={styles.desliza} contentContainerStyle={styles.contenido} showsVerticalScrollIndicator persistentScrollbar>
        {tab.id === VOICE_TAB ? (
          <VoicePersonaPicker />
        ) : (
          groups.map((g) => (
            <Animated.View
              key={g.key}
              entering={FadeIn.duration(160)}
              style={styles.grupo}
              onLayout={(e) => {
                const y = e.nativeEvent.layout.y;
                tops.current.set(g.key, y);
                if (pending.current === g.key) {
                  pending.current = null;
                  scroll.current?.scrollTo({ y: Math.max(0, y - 6), animated: false });
                }
              }}
            >
              {several ? <Text style={styles.grupoTitulo}>{groupTitle(g, config)}</Text> : null}
              <GroupOptions group={g} config={config} onSet={onSet} />
            </Animated.View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

/** Las opciones de un grupo según su clase: tonos, niveles o piezas (con su muestra en 3D si la tiene). */
function GroupOptions({ group, config, onSet }: { group: Group; config: AvatarConfig; onSet: (key: AvatarKey, value: string | number) => void }) {
  const { key } = group;
  const title = groupTitle(group, config);
  if (key in COLOR_FIELDS) return <ColorOptions field={key as ColorKey} title={title} value={config[key as ColorKey]} onPick={(v) => onSet(key, v)} />;
  if (key in LEVEL_FIELDS) return <LevelOptions field={key as LevelKey} title={title} value={config[key as LevelKey]} onPick={(v) => onSet(key, v)} />;
  return (
    <ShapeOptions
      title={title}
      labels={SHAPE_FIELDS[key as ShapeKey]}
      value={String(config[key as ShapeKey])}
      onPick={(v) => onSet(key, v)}
      columns={4}
      picture={hasSample(key) ? (id, size) => <OptionSample field={key} id={id} config={config} size={size} /> : undefined}
    />
  );
}

const PARTE = 92;

/** La fila de partes. `flagged`: la que conviene revisar (lo que propusieron tus fotos). */
export function PartRow({ active, onPick, flagged }: { active: string; onPick: (id: string) => void; flagged?: string | undefined }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const [vista, setVista] = useState({ x: 0, ancho: 0, total: 0 });
  const antes = vista.x > 4;
  const despues = vista.x + vista.ancho < vista.total - 4;
  const mover = (lado: 1 | -1) => scroll.current?.scrollTo({ x: Math.max(0, vista.x + lado * vista.ancho * 0.7), animated: !prefersReducedMotion() });
  // La parte elegida (por ejemplo, desde «Revisar barba») siempre a la vista.
  useEffect(() => {
    const k = TABS.findIndex((t) => t.id === active);
    if (k < 0 || !vista.ancho) return;
    const izq = k * (PARTE + 8);
    if (izq < vista.x || izq + PARTE > vista.x + vista.ancho) scroll.current?.scrollTo({ x: Math.max(0, izq - 8), animated: !prefersReducedMotion() });
    // Solo al cambiar de parte: mover la fila a mano no la devuelve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, vista.ancho > 0]);
  return (
    <View style={styles.fila}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.partes}
        scrollEventThrottle={48}
        onScroll={(e) => {
          const x = e.nativeEvent.contentOffset.x;
          setVista((v) => (Math.abs(v.x - x) < 4 ? v : { ...v, x }));
        }}
        onLayout={(e) => {
          const ancho = e.nativeEvent.layout.width;
          setVista((v) => ({ ...v, ancho }));
        }}
        onContentSizeChange={(total) => setVista((v) => ({ ...v, total }))}
        accessibilityRole="tablist"
      >
        {TABS.map((t) => (
          <Parte key={t.id} tab={t} on={t.id === active} marcada={t.id === flagged} onPress={() => onPick(t.id)} />
        ))}
      </ScrollView>
      {antes ? <Flecha lado={-1} onPress={() => mover(-1)} /> : null}
      {despues ? <Flecha lado={1} onPress={() => mover(1)} /> : null}
    </View>
  );
}

function Parte({ tab, on, marcada, onPress }: { tab: Tab; on: boolean; marcada: boolean; onPress: () => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.96 });
  const tinta = on ? '#FFFFFF' : color.tinta;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={marcada ? `${tab.label}, para revisar` : tab.label}
      accessibilityState={{ selected: on }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[styles.parte, on && styles.parteOn, marcada && !on && styles.parteMarcada, estilo]}>
        <Icon name={tab.icon} size={30} color={on ? '#FFFFFF' : color.marca} />
        <Text style={[styles.parteTexto, { color: tinta }]} numberOfLines={2} android_hyphenationFrequency="normal">
          {tab.short ?? tab.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function Flecha({ lado, onPress }: { lado: 1 | -1; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lado > 0 ? 'Ver más partes' : 'Ver las partes de antes'}
      onPress={onPress}
      hitSlop={4}
      style={[styles.flecha, lado > 0 ? styles.flechaDer : styles.flechaIzq]}
    >
      <Icon name={lado > 0 ? 'derecha' : 'izquierda'} size={26} color={color.tinta} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lamina: { backgroundColor: '#FFFFFF', borderRadius: 28, overflow: 'hidden', ...sombra.suave },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4 },
  titulo: { flex: 1, fontFamily: fuente.titulo, fontSize: 24, lineHeight: 29, color: color.tinta },
  azar: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 14, borderRadius: medida.pildora, backgroundColor: color.niebla },
  azarTexto: { fontFamily: fuente.fuerte, fontSize: 17, color: color.marca },
  desliza: { flexGrow: 0, flexShrink: 1 },
  contenido: { gap: 14, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 16 },
  grupo: { gap: 6 },
  grupoTitulo: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 23, color: color.tinta2, paddingHorizontal: 4 },
  fila: { justifyContent: 'center' },
  partes: { gap: 8, paddingVertical: 2 },
  parte: {
    width: PARTE,
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    ...sombra.suave,
  },
  parteOn: { backgroundColor: color.marca },
  parteMarcada: { borderWidth: 3, borderColor: color.sol },
  parteTexto: { fontFamily: fuente.fuerte, fontSize: 16, lineHeight: 19, textAlign: 'center' },
  flecha: { position: 'absolute', width: 48, height: 64, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.96)', ...sombra.suave },
  flechaDer: { right: -4 },
  flechaIzq: { left: -4 },
});
