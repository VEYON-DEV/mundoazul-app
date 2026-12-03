import type { AvatarConfig, AvatarPhotoResult } from '@mundoazul/shared';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { AvatarPhotoState } from '../../lib/avatar-photo/session';
import { Boton, color, fuente, medida, sombra } from '../../ui/adn';
import { Icon } from '../../ui/icons';
import { Screen, Steps } from '../../ui/kit';
import { FieldStage } from '../../world/FieldStage';
import { describeChanges } from './photo-changes';

/*
 * ¿Se parece a ti? Arriba, tu foto y la cara de tu personaje ya ajustado, del mismo tamaño; en la
 * escena, tu personaje de cuerpo entero. Una tarjeta corta pregunta si se parece: «Sí, guardar»
 * lo guarda tal cual y «Cambiar algo» abre el probador con la propuesta. Sin lista de cambios a
 * la vista (pueden ser muchos): el lector de pantalla sí los nombra. El bastón solo se pone si la
 * persona lo elige. Pedir otro ajuste y descartar quedan como opciones chicas.
 */

const MAX_ROUND = 2;

interface Props {
  state: AvatarPhotoState & { result: AvatarPhotoResult };
  /** Tu personaje con la propuesta, para verlo de cuerpo entero en la escena. */
  config: AvatarConfig;
  /** Preguntar por el bastón: se vio uno, o el candidato lo trae y tú no lo llevabas. */
  askCane: boolean;
  showSteps: boolean;
  saving: boolean;
  /** «Sí, guardar»: guarda la propuesta (con el bastón elegido, si se preguntó). */
  onSave: (cane: boolean | null) => void;
  /** «Cambiar algo»: sigue en el probador con la propuesta. */
  onEdit: (cane: boolean | null) => void;
  onRefine: () => void;
  onDiscard: () => void;
}

export function PhotoReview({ state, config, askCane, showSteps, saving, onSave, onEdit, onRefine, onDiscard }: Props) {
  const { result } = state;
  const { width, fontScale } = useWindowDimensions();
  const [cane, setCane] = useState<boolean | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const changes = describeChanges(result.changes, result.proposal);
  const photo = state.photos.find((p) => p.kind === 'cara')?.uri ?? null;
  const bust = state.previews.find((p) => p.view === 'busto')?.uri ?? null;
  const left = MAX_ROUND - result.round;
  const waiting = askCane && cane === null;
  const answer = askCane ? cane : null;
  const circle = Math.min(150, Math.floor((width - 28 - 56) / 2));
  const said = changes.length ? `Cambié ${changes.map((c) => c.title.toLowerCase()).join(', ')}.` : 'Tu personaje ya se parecía a tu foto.';

  const caras = (
    <View style={styles.caras} accessible accessibilityLabel={`Tu foto junto a la cara de tu personaje. ${said}`}>
      <Circulo size={circle} uri={photo} cover />
      <Icon name="derecha" size={30} color={color.tinta} />
      <Circulo size={circle} uri={bust} />
    </View>
  );

  const tarjeta = (
    <View style={styles.tarjeta}>
      {discarding ? (
        <>
          <Text style={styles.titulo} accessibilityRole="header">
            ¿Descartar esta propuesta?
          </Text>
          <Text style={styles.linea}>Se borran sus piezas y vuelves a tu personaje guardado.</Text>
          <Boton texto="Sí, descartar" variante="peligro" icono="borrar" alto={medida.toque} cargando={state.busy} onPress={onDiscard} />
          <Enlace texto="No, conservarla" disabled={state.busy} onPress={() => setDiscarding(false)} />
        </>
      ) : (
        <>
          <Text style={styles.titulo} accessibilityRole="header">
            ¿Se parece a ti?
          </Text>
          <Text style={styles.linea}>Elegí lo más parecido a tu foto.</Text>
          {askCane ? (
            <View style={styles.baston}>
              <Text style={styles.pregunta}>En tu foto aparece un bastón. ¿Lo lleva tu personaje?</Text>
              <View style={styles.par} accessibilityRole="radiogroup">
                <Eleccion texto="Con bastón" on={cane === true} onPress={() => setCane(true)} />
                <Eleccion texto="Sin bastón" on={cane === false} onPress={() => setCane(false)} />
              </View>
            </View>
          ) : null}
          <Boton texto="Sí, guardar" icono="check" alto={medida.toque} cargando={saving} desactivado={waiting || state.busy} onPress={() => onSave(answer)} />
          <Enlace texto="Cambiar algo" grande disabled={saving || state.busy} onPress={() => onEdit(answer)} />
          <View style={styles.chicas}>
            {result.canRefine && left > 0 ? <Enlace texto="Probar otro ajuste" disabled={saving || state.busy} onPress={onRefine} /> : null}
            <Enlace texto="Descartar" disabled={saving || state.busy} onPress={() => setDiscarding(true)} />
          </View>
        </>
      )}
    </View>
  );

  // Con letra grande no cabe sobre la escena: va en una pantalla que se desliza.
  if (fontScale >= 1.3) {
    return (
      <Screen>
        {showSteps ? <Steps current={1} total={3} label="Tu personaje" /> : null}
        {caras}
        {tarjeta}
      </Screen>
    );
  }
  return (
    <FieldStage
      config={config}
      island="ciudad"
      gesture={{ kind: 'wave', key: 1 }}
      top={
        <>
          {showSteps ? <Steps current={1} total={3} label="Tu personaje" /> : null}
          {caras}
        </>
      }
      bottom={tarjeta}
    />
  );
}

function Circulo({ size, uri, cover = false }: { size: number; uri: string | null; cover?: boolean }) {
  return (
    <View style={[styles.circulo, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode={cover ? 'cover' : 'contain'} accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

/** Una de dos respuestas: la elegida, rellena de azul y con su check. */
function Eleccion({ texto, on, onPress }: { texto: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.eleccion, on && styles.eleccionOn]}>
      {on ? <Icon name="check" size={22} color="#FFFFFF" /> : null}
      <Text style={[styles.eleccionTexto, on && { color: '#FFFFFF' }]}>{texto}</Text>
    </Pressable>
  );
}

function Enlace({ texto, grande = false, disabled = false, onPress }: { texto: string; grande?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} style={[styles.enlace, disabled && { opacity: 0.5 }]}>
      <Text style={grande ? styles.enlaceGrande : styles.enlaceChico}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caras: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: 6 },
  circulo: { overflow: 'hidden', borderWidth: 5, borderColor: '#FFFFFF', backgroundColor: '#E9F5FF', ...sombra.tarjeta },
  tarjeta: { gap: 10, padding: 18, borderRadius: 30, backgroundColor: '#FFFFFF', ...sombra.tarjeta },
  titulo: { fontFamily: fuente.titulo, fontSize: 30, lineHeight: 35, color: color.tinta, textAlign: 'center' },
  linea: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 24, color: color.tinta, textAlign: 'center' },
  baston: { gap: 8 },
  pregunta: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 23, color: color.tinta },
  par: { flexDirection: 'row', gap: 10 },
  eleccion: { flex: 1, minHeight: medida.toque, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 20, borderWidth: 2, borderColor: color.niebla, backgroundColor: color.niebla },
  eleccionOn: { backgroundColor: color.marca, borderColor: color.marca },
  eleccionTexto: { fontFamily: fuente.titulo, fontSize: 18, color: color.tinta },
  enlace: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  enlaceGrande: { fontFamily: fuente.titulo, fontSize: 20, color: color.tinta, textDecorationLine: 'underline' },
  enlaceChico: { fontFamily: fuente.fuerte, fontSize: 16, color: color.tinta2, textDecorationLine: 'underline' },
  chicas: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 8 },
});
