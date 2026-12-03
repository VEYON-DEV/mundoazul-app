import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { aparecer, Boton, color, fuente, medida } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import type { ActivityProps } from '../types';
import { Firma, Lienzo } from './Lienzo';
import { Escuchar, FilaModelo, LETRAS, Pildora, Pizarra, Sello, Tiza, useDestello } from './pizarra';
import { useMiNombre } from './use-mi-nombre';

/*
 * Mi nombre: tu nombre escrito arriba en la pizarra, letra por letra con la que toca en dorado; se
 * traza cada una y al final se firma de corrido, sin revisión. Qué letra va se ve en la cápsula de
 * arriba. Si la cuenta no tiene apodo, una tarjeta «Para quien te acompaña» pide escribirlo (no se
 * guarda).
 */

export default function MiNombre(props: ActivityProps) {
  const n = useMiNombre(props);
  const [nombre, setNombre] = useState('');
  const t = n.trazo;
  const sello = useDestello(t.resultado === 'bien' ? t.evaluaciones : null);
  const { avance } = props;
  // Solo cuentan las letras que se trazan; en la firma ya están todas.
  const total = n.caracteres.filter(({ glifo }) => glifo).length;
  const hecho = n.paso === 'traza' ? Math.min(t.indice + 1, total) : n.paso === 'firma' || n.paso === 'fin' ? total : 0;
  useEffect(() => {
    if (total && hecho > 0) avance?.({ hecho, total });
  }, [avance, hecho, total]);

  if (n.paso === 'cargando') {
    return (
      <Pizarra style={s.flex} contenido={s.centro}>
        <Tiza tamano={30}>Preparando tu pizarra…</Tiza>
      </Pizarra>
    );
  }

  if (n.paso === 'pide-nombre') {
    return (
      <View style={s.flex}>
        <View style={s.acompana}>
          <View style={s.acompanaTitulo}>
            <Icon name="personas" size={26} />
            <Text style={s.acompanaTexto}>Para quien te acompaña</Text>
          </View>
          <Text style={s.ayuda}>Escribe aquí su nombre. Solo se usa en esta pizarra y no se guarda.</Text>
          <TextInput
            value={nombre}
            onChangeText={setNombre}
            onSubmitEditing={() => n.ponerNombre(nombre)}
            placeholder="Por ejemplo: Rosa"
            placeholderTextColor={color.tinta2}
            autoCapitalize="words"
            autoCorrect={false}
            // No se guarda: tampoco se le ofrece al autocompletado del teléfono.
            autoComplete="off"
            importantForAutofill="no"
            textContentType="none"
            maxLength={12}
            accessibilityLabel="Nombre para escribir"
            style={s.campo}
          />
          {n.errorNombre ? <Text style={s.error}>{n.errorNombre}</Text> : null}
        </View>
        <View style={s.abajo}>
          <Escuchar onPress={n.escucharOtraVez} hablando={n.hablando} style={s.mitad} />
          <Boton texto="Listo" onPress={() => n.ponerNombre(nombre)} desactivado={!nombre.trim()} style={s.principal} />
        </View>
      </View>
    );
  }

  const letras = n.caracteres.map((c) => c.texto);
  const actual = n.paso === 'traza' ? n.indiceCaracter : null;
  const ahora = actual !== null ? n.caracteres[actual]?.texto ?? '' : '';
  const firmando = n.paso === 'firma' || n.paso === 'fin';

  return (
    <View style={s.flex}>
      <Pizarra style={s.flex} contenido={s.tabla}>
        <FilaModelo letras={letras} actual={actual} etiqueta={`Tu nombre: ${letras.join('')}${ahora ? `. Ahora la letra ${ahora}` : ''}`} />
        {n.paso === 'traza' && t.glifo ? (
          // Solo un fundido, sin desplazarse: la persona puede empezar a trazar apenas aparece.
          <Animated.View key={`l${t.indice}`} entering={aparecer(180)} exiting={FadeOut.duration(120)} style={s.flex}>
            <Lienzo glifo={t.glifo} guia={t.guia} tinta={t.tinta} demostrar={t.demostrar} acciones={t} etiqueta={`Traza la letra ${ahora}`} />
          </Animated.View>
        ) : null}
        {firmando ? (
          <Animated.View entering={aparecer(220)} style={s.flex}>
            <Text style={s.firmaTitulo}>Tu firma</Text>
            <Firma tinta={n.firma.tinta} acciones={n.firma} />
          </Animated.View>
        ) : null}
        {sello && n.paso === 'traza' ? <Sello clave={t.evaluaciones} /> : null}
      </Pizarra>
      <View style={s.abajo}>
        <Escuchar onPress={n.escucharOtraVez} hablando={n.hablando} style={s.mitad} />
        {firmando ? (
          // En la firma «Borrar» queda siempre en su sitio (apagado sin tinta): así el espacio para firmar no cambia de tamaño.
          <Pildora texto="Borrar" icono="borrar" etiqueta="Borrar la firma" onPress={n.firma.borrar} desactivado={n.paso !== 'firma' || !n.firma.tinta.length} style={s.mitad} />
        ) : (
          <Pildora texto="Borrar" icono="borrar" etiqueta="Borrar lo que escribiste" onPress={t.borrar} style={s.mitad} />
        )}
        {firmando ? (
          <Boton
            texto={n.errorGuardado ? 'Guardar otra vez' : 'Listo'}
            onPress={n.listo}
            cargando={n.guardando}
            desactivado={!n.errorGuardado && (n.paso === 'fin' || !n.firma.tinta.length)}
            style={s.largo}
          />
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabla: { flex: 1, paddingHorizontal: 6 },
  firmaTitulo: { fontFamily: fuente.fuerte, fontSize: 18, color: LETRAS.tiza, textAlign: 'center', marginTop: 8 },
  // Las dos píldoras comparten la fila; si con letra grande no caben, la segunda baja.
  abajo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12 },
  mitad: { flexGrow: 1, flexBasis: 130 },
  principal: { flexGrow: 1.3, flexBasis: 140 },
  // «Listo» de la firma va ancho, en su propia fila, debajo de las píldoras.
  largo: { flexGrow: 1, flexBasis: '100%' },
  acompana: { flex: 1, backgroundColor: '#DCEBFF', borderRadius: medida.radioTarjeta, padding: 16, gap: 12 },
  acompanaTitulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  acompanaTexto: { fontFamily: fuente.titulo, fontSize: 21, color: color.tinta },
  ayuda: { fontFamily: fuente.texto, fontSize: 18, lineHeight: 24, color: color.tinta },
  campo: { minHeight: 64, borderRadius: 18, backgroundColor: '#FFFFFF', paddingHorizontal: 16, fontFamily: fuente.titulo, fontSize: 26, color: color.tinta, borderWidth: 2, borderColor: color.marca },
  error: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 23, color: color.peligro },
});
