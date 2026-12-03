import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { aparecer, Boton } from '../../../ui/adn';
import type { ActivityProps } from '../types';
import { Lienzo } from './Lienzo';
import { Escuchar, FilaModelo, Pildora, Pizarra, Sello, Tiza, useDestello } from './pizarra';
import { useEscribir } from './use-escribir';

/*
 * Escribir con el dedo: una letra a la vez en la pizarra, sobre la pauta de cuatro líneas.
 * Arriba, la palabra o la letra que se está escribiendo con la actual resaltada; al centro, el
 * lienzo; abajo, «Escuchar» y «Borrar». Se revisa sola al levantar el dedo. Cuántas van se ve
 * en la cápsula de arriba.
 */

export default function Escribir(props: ActivityProps) {
  const e = useEscribir(props);
  const t = e.trazo;
  const sello = useDestello(t.resultado === 'bien' ? t.evaluaciones : null);
  const { avance } = props;
  const total = e.tareas.length;
  const hecho = e.paso === 'fin' ? total : e.indiceTarea + 1;
  useEffect(() => {
    if (total && hecho > 0) avance?.({ hecho, total });
  }, [avance, hecho, total]);

  if (e.paso === 'cargando' || !e.tarea) {
    // Al final no hay letra que trazar; si el guardado falló, abajo queda «Guardar otra vez».
    const fallo = e.paso === 'fin' && Boolean(e.errorGuardado);
    return (
      <View style={s.flex}>
        <Pizarra style={s.flex} contenido={s.centro}>
          <Tiza tamano={30}>{e.paso === 'fin' ? (fallo ? 'No pude guardar tu avance.' : '¡Listo!') : 'Preparando tu pizarra…'}</Tiza>
        </Pizarra>
        {fallo ? (
          <View style={s.abajo}>
            <Escuchar onPress={e.escucharOtraVez} hablando={e.hablando} style={s.mitad} />
            <Boton texto="Guardar otra vez" onPress={e.seguir} cargando={e.guardando} style={s.largo} />
          </View>
        ) : null}
      </View>
    );
  }
  const letras = [...e.tarea.texto];
  return (
    <View style={s.flex}>
      <Pizarra style={s.flex} contenido={s.tabla}>
        <FilaModelo letras={letras} actual={e.indiceEnTarea} etiqueta={`Escribe: ${e.tarea.texto}`} />
        {t.glifo ? (
          // Solo un fundido, sin desplazarse: la persona puede empezar a trazar apenas aparece.
          <Animated.View key={`${e.indiceTarea}-${e.indiceEnTarea}`} entering={aparecer(180)} exiting={FadeOut.duration(120)} style={s.flex}>
            <Lienzo glifo={t.glifo} guia={t.guia} tinta={t.tinta} demostrar={t.demostrar} acciones={t} etiqueta={`Traza la letra ${letras[e.indiceEnTarea] ?? ''}`} />
          </Animated.View>
        ) : null}
        {sello ? <Sello clave={t.evaluaciones} /> : null}
      </Pizarra>
      <View style={s.abajo}>
        <Escuchar onPress={e.escucharOtraVez} hablando={e.hablando} style={s.mitad} />
        {e.errorGuardado ? (
          <Boton texto="Guardar otra vez" onPress={e.seguir} cargando={e.guardando} style={s.largo} />
        ) : (
          <Pildora texto="Borrar" icono="borrar" etiqueta="Borrar lo que escribiste" onPress={t.borrar} style={s.mitad} />
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabla: { flex: 1, paddingHorizontal: 6 },
  // Las dos píldoras comparten la fila; si con letra grande no caben, la segunda baja.
  abajo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12 },
  mitad: { flexGrow: 1, flexBasis: 130 },
  // «Guardar otra vez» no cabe junto a «Escuchar» en un celular angosto: va en su propia fila.
  largo: { flexGrow: 1, flexBasis: '100%' },
});
