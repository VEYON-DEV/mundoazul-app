import { type AvatarConfig, type AvatarKey, CLOTH, legacyAvatarColors, SHAPE_FIELDS, toLegacyV3 } from '@mundoazul/shared';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Boton, color, fuente, medida, sombra } from '../../ui/adn';
import { Icon } from '../../ui/icons';
import { AvatarPreview } from '../../world/AvatarPreview';
import type { Activity } from '../../world/person-anim';
import { wearPiece } from '../../world/person-materials';
import { useStageFrame } from '../../world/stage-frame';
import { type GroupKey, OUTFIT_TABS, TABS, visibleGroups } from './editor-tabs';
import { PartRow, PartSheet } from './probador';

const OUTFIT = Object.values(CLOTH).map((c) => c.hex);
/** Margen de lo que flota contra los bordes. */
const EDGE = 10;

interface Props {
  initial: AvatarConfig;
  onSave: (config: AvatarConfig) => void;
  saveLabel: string;
  saving?: boolean;
  /** Arriba, flotando sobre la escena (pasos del registro o volver a tu casa). */
  header?: ReactNode;
  gesture?: { kind: Activity; key: number };
  /** Si se pasa, aparece «Con mis fotos» arriba; recibe lo que se ve, para partir de ahí. */
  onPhotos?: (config: AvatarConfig) => void;
  /** Viene de fotos: abre en Cabello y pide revisar cabello, barba y lentes antes de guardar. */
  review?: boolean;
  /** Sin barra de pestañas debajo hay que dejar libre el borde inferior del teléfono. */
  bottomInset?: boolean;
  /** Lo que «Deshacer» devuelve al abrir (tu versión, después de mirar lo guardado). */
  undoTo?: AvatarConfig;
  /** Guardar no está disponible (el aviso de arriba dice por qué). */
  blocked?: boolean;
}

/**
 * El probador de tu miniyó: tu personaje grande en la escena, que se gira deslizando el dedo.
 * Abajo, la lámina con las opciones de la parte elegida (todas a la vista, un toque cada una) y la
 * fila de partes. Al elegir una parte de la cara la cámara se acerca a ella; las del cuerpo se ven
 * de cuerpo entero. «Deshacer» y el botón de guardar siempre a la vista. Nada se guarda solo.
 */
export function AvatarEditor({ initial, onSave, saveLabel, saving, header, gesture, onPhotos, review = false, bottomInset = true, undoTo, blocked = false }: Props) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const stage = useStageFrame();
  const [config, setConfig] = useState(initial);
  const [history, setHistory] = useState<AvatarConfig[]>(undoTo ? [undoTo] : []);
  // Abre en el cabello: es lo que más te distingue y lo que más conviene revisar después de las fotos.
  const [partId, setPartId] = useState('cabello');
  const [groupKey, setGroupKey] = useState<GroupKey | null>(null);

  const tab = TABS.find((t) => t.id === partId) ?? TABS[0]!;
  const groups = visibleGroups(tab, config);
  const below = (bottomInset ? insets.bottom : 0) + EDGE;

  /** Abrir una parte; con `key`, además se trae a la vista ese grupo. */
  const openPart = (id: string, key: GroupKey | null = null) => {
    setPartId(id);
    setGroupKey(key);
  };
  const apply = (next: AvatarConfig) => {
    setHistory((h) => [...h.slice(-40), config]);
    setConfig(next);
  };
  const set = (key: AvatarKey, value: string | number) => {
    if (config[key] === value) return;
    apply(wearPiece(config, key, value));
  };
  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setConfig(prev);
  };
  const surprise = () => {
    const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
    const S = SHAPE_FIELDS;
    const outfit: AvatarConfig = {
      ...config,
      top: pick(Object.keys(S.top)) as AvatarConfig['top'],
      pattern: pick(['liso', 'liso', 'rayas', 'cuadros', 'flores', 'puntos', 'andino'] as const),
      topColor: pick(OUTFIT),
      topColor2: pick(OUTFIT),
      bottom: pick(Object.keys(S.bottom)) as AvatarConfig['bottom'],
      bottomColor: pick([CLOTH.marino, CLOTH.gris, CLOTH.beige, CLOTH.cafe, CLOTH.negro, CLOTH.oliva, CLOTH.vino]).hex,
      shoes: pick(Object.keys(S.shoes)) as AvatarConfig['shoes'],
      shoesColor: pick([CLOTH.cafe, CLOTH.negro, CLOTH.marino, CLOTH.blanco, CLOTH.vino, CLOTH.beige]).hex,
      hat: pick(['ninguno', 'ninguno', 'sombrero-paja', 'sombrero-andino', 'sombrero-ala', 'gorra', 'boina', 'chullo'] as const),
      neck: pick(['ninguno', 'ninguno', 'bufanda', 'chal', 'perlas', 'collar', 'corbata', 'panuelo'] as const),
    };
    // Un tono al azar para lo que se acaba de vestir, repartido como un acento clásico
    // (perlas blancas, collar dorado); aretes, muñeca, mano y amarre no cambian.
    const dyed = legacyAvatarColors({ ...toLegacyV3(outfit), accentColor: pick(OUTFIT) });
    const { hatColor, hatColor2, neckColor, topTrimColor, bottomTrimColor, bottomColor2 } = dyed;
    apply({ ...outfit, hatColor, hatColor2, neckColor, topTrimColor, bottomTrimColor, bottomColor2 });
  };

  return (
    <View style={styles.root} onLayout={stage.on.root}>
      {/* En el probador no gira solo: se gira con el dedo y queda donde lo dejaste. */}
      <AvatarPreview full config={config} focus={tab.focus} spin={false} frame={stage.frame} {...(gesture ? { gesture } : {})} />

      <View style={[styles.top, { paddingTop: insets.top + 6 }]} onLayout={stage.on.top} pointerEvents="box-none">
        {header}
        {onPhotos ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Armar con mis fotos" onPress={() => onPhotos(config)} hitSlop={4} style={styles.photos}>
            <Icon name="camara" size={24} color={color.marca} />
            <Text style={styles.photosText}>Con mis fotos</Text>
          </Pressable>
        ) : null}
        {review ? <ReviewNote onJump={openPart} /> : null}
      </View>

      <View style={[styles.bottom, { paddingBottom: below }]} onLayout={stage.on.bottom} pointerEvents="box-none">
        <View style={styles.hint} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Icon name="girar" size={20} color={color.tinta} />
          <Text style={styles.hintText}>Desliza para girarlo</Text>
        </View>
        <PartSheet
          tab={tab}
          groups={groups}
          group={groupKey}
          config={config}
          onSet={set}
          onSurprise={OUTFIT_TABS.has(tab.id) ? surprise : undefined}
          maxHeight={Math.max(180, height * 0.34)}
        />
        <PartRow active={tab.id} onPick={(id) => openPart(id)} flagged={review ? 'cabello' : undefined} />
        <View style={styles.actions}>
          <Boton
            texto="Deshacer"
            icono="deshacer"
            variante="claro"
            alto={medida.toque}
            desactivado={history.length === 0}
            onPress={undo}
            style={styles.undo}
          />
          <Boton texto={saveLabel} alto={medida.toque} cargando={saving === true} desactivado={blocked} onPress={() => onSave(config)} style={styles.save} />
        </View>
      </View>
    </View>
  );
}

/** Viene de fotos: es una propuesta, con atajos a lo que más se equivoca. */
function ReviewNote({ onJump }: { onJump: (tab: string, key: GroupKey) => void }) {
  const jumps: { label: string; tab: string; key: GroupKey }[] = [
    { label: 'Peinado', tab: 'cabello', key: 'hairStyle' },
    { label: 'Barba', tab: 'cabello', key: 'facialHair' },
    { label: 'Lentes', tab: 'ojos', key: 'glasses' },
  ];
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.review} accessibilityLiveRegion="polite">
      <Text style={styles.reviewText}>Así te vi en tus fotos. Revisa cabello, barba y lentes antes de guardar.</Text>
      <View style={styles.reviewJumps}>
        {jumps.map((j) => (
          <Pressable key={j.key} accessibilityRole="button" accessibilityLabel={`Revisar ${j.label.toLowerCase()}`} onPress={() => onJump(j.tab, j.key)} style={styles.reviewJump}>
            <Text style={styles.reviewJumpText}>{j.label}</Text>
          </Pressable>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 8, paddingHorizontal: EDGE },
  photos: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingHorizontal: 18, borderRadius: medida.pildora, backgroundColor: '#FFFFFF', ...sombra.suave },
  photosText: { fontFamily: fuente.fuerte, fontSize: 18, color: color.marca },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: EDGE },
  hint: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: medida.pildora, backgroundColor: 'rgba(255,255,255,0.82)' },
  hintText: { fontFamily: fuente.fuerte, fontSize: 17, color: color.tinta },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // «Deshacer» del ancho de su texto; guardar se lleva el resto.
  undo: { flexShrink: 0 },
  save: { flex: 1 },
  review: { gap: 8, padding: 12, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.96)', ...sombra.suave },
  reviewText: { fontFamily: fuente.fuerte, fontSize: 17, lineHeight: 22, color: color.tinta },
  reviewJumps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reviewJump: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: medida.pildora, borderWidth: 2, borderColor: color.marca, backgroundColor: '#FFFFFF' },
  reviewJumpText: { fontFamily: fuente.fuerte, fontSize: 17, color: color.marca },
});
