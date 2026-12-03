import { CONSENTS, DEFAULT_AVATAR } from '@mundoazul/shared';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useMe, useRecordConsents } from '../../api/queries';
import { Boton, color, fuente, Hoja, medida, sombra } from '../../ui/adn';
import { FieldBubble } from '../../ui/FieldBubble';
import { Icon, type IconName } from '../../ui/icons';
import { Notice, Screen, Steps } from '../../ui/kit';
import { FieldStage } from '../../world/FieldStage';

/*
 * Antes de usar fotos se cuenta, sin rodeos, qué pasa con ellas: tres frases cortas a la vista y
 * el detalle completo en «Leer todo» (las copias temporales del celular, el borrador de siete
 * días). Aceptar y abrir la cámara es un solo toque; armarlo a mano queda como opción más chica.
 */

const RESUMEN: readonly { icono: IconName; fondo: string; texto: string }[] = [
  { icono: 'candado', fondo: '#DCE7FF', texto: 'Mando tu foto a un servicio de inteligencia artificial autorizado, solo para armar tu personaje.' },
  { icono: 'camara', fondo: '#FFEBC2', texto: 'No guardo tus fotos.' },
  { icono: 'check', fondo: '#D8F3DF', texto: 'Tu personaje cambia solo si tú lo guardas.' },
];

const DETALLE = [
  'Se envían a un servicio de inteligencia artificial autorizado, solo para proponer las piezas de tu personaje.',
  'No se guardan en tu cuenta. En tu celular se usan copias temporales que se limpian al terminar o cancelar; si la app se cierra antes, se intenta limpiarlas la próxima vez que uses fotos.',
  'Guardamos un borrador con las piezas propuestas que puedes recuperar durante siete días. Nunca guarda tus fotos ni los dibujos de prueba.',
  'Tu personaje cambia solo cuando tocas Guardar.',
];

const SALUDO = 'Con una foto de tu cara te armo igualito a ti.';

export function PhotoConsent({ showSteps, onAccepted, onManual }: { showSteps: boolean; onAccepted: () => void; onManual: () => void }) {
  const me = useMe();
  const record = useRecordConsents();
  const { fontScale } = useWindowDimensions();
  const [leyendo, setLeyendo] = useState(false);
  const c = CONSENTS.fotos;
  const aceptar = () => record.mutate([{ kind: 'fotos', version: c.version, accepted: true }], { onSuccess: onAccepted });

  const tarjeta = (
    <View style={styles.tarjeta}>
      {RESUMEN.map((r) => (
        <View key={r.texto} style={styles.fila}>
          <View style={[styles.ficha, { backgroundColor: r.fondo }]}>
            <Icon name={r.icono} size={30} color={color.marca} />
          </View>
          <Text style={styles.frase}>{r.texto}</Text>
        </View>
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Leer todo lo que pasa con tus fotos" onPress={() => setLeyendo(true)} hitSlop={8} style={styles.leer}>
        <Text style={styles.leerTexto}>Leer todo</Text>
      </Pressable>
      {record.isError ? <Notice text={record.error.message} /> : null}
      <Boton texto="Tomar la foto de mi cara" icono="camara" alto={medida.toque} cargando={record.isPending} onPress={aceptar} />
      <Pressable accessibilityRole="button" onPress={onManual} hitSlop={6} style={styles.manual}>
        <Text style={styles.manualTexto}>Mejor lo armo yo</Text>
      </Pressable>
    </View>
  );

  const detalle = (
    <Hoja visible={leyendo} onCerrar={() => setLeyendo(false)} titulo={c.title} texto={c.body}>
      <ScrollView style={styles.detalle} contentContainerStyle={{ gap: 10 }}>
        {DETALLE.map((linea) => (
          <View key={linea} style={styles.fila}>
            <Icon name="info" size={22} color={color.marca} />
            <Text style={styles.detalleTexto}>{linea}</Text>
          </View>
        ))}
      </ScrollView>
      <Boton texto="Entendido" variante="claro" alto={medida.toque} onPress={() => setLeyendo(false)} />
    </Hoja>
  );

  // Con letra grande no cabe sobre la escena: va en una pantalla que se desliza.
  if (fontScale >= 1.3) {
    return (
      <Screen>
        {showSteps ? <Steps current={1} total={3} label="Tu personaje" /> : null}
        <FieldBubble text={SALUDO} />
        {tarjeta}
        {detalle}
      </Screen>
    );
  }
  return (
    <>
      <FieldStage
        config={me.data?.avatar ?? DEFAULT_AVATAR}
        island="ciudad"
        gesture={{ kind: 'wave', key: 1 }}
        top={
          <>
            {showSteps ? <Steps current={1} total={3} label="Tu personaje" /> : null}
            <FieldBubble text={SALUDO} />
          </>
        }
        bottom={tarjeta}
      />
      {detalle}
    </>
  );
}

const styles = StyleSheet.create({
  tarjeta: { gap: 12, padding: 18, borderRadius: 30, backgroundColor: '#FFFFFF', ...sombra.tarjeta },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ficha: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  frase: { flex: 1, fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 23, color: color.tinta },
  leer: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  leerTexto: { fontFamily: fuente.titulo, fontSize: 18, color: color.marca, textDecorationLine: 'underline' },
  manual: { alignSelf: 'stretch', minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: medida.pildora, backgroundColor: color.niebla },
  manualTexto: { fontFamily: fuente.titulo, fontSize: 18, color: color.marca },
  detalle: { maxHeight: 320 },
  detalleTexto: { flex: 1, fontFamily: fuente.texto, fontSize: 17, lineHeight: 23, color: color.tinta },
});
