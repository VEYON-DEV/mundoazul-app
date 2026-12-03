import type { LetterLessonId } from '@mundoazul/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { Boton, color, Enlace, entrar, fuente, Hoja, medida } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import type { ActivityProps } from '../types';
import { ejerciciosDe, type FichaLetra } from './leccion-modelo';
import { Escuchar, Ficha, type EstadoFicha, Lamina, LETRAS, PalabraResaltada, Pizarra, Tiza } from './pizarra';
import { useLeccion } from './use-leccion';

/*
 * Aprender letras: toda la lección pasa en la pizarra. Conoce (la letra grande y su lámina),
 * Escucha (las sílabas en fichas de madera que se iluminan con la voz), Encuentra (¿dónde dice…?),
 * Arma (la palabra con su dibujo) y Lee (la frase, palabra por palabra). Abajo, siempre a mano,
 * «Escuchar» y, cuando toca, «Seguir»; debajo, el enlace «Otra letra». En qué paso va se ve en la
 * cápsula de arriba. Nada exige leer las instrucciones.
 */

type Leccion = ReturnType<typeof useLeccion>;

export default function Letras(props: ActivityProps) {
  const l = useLeccion(props);
  const [eligiendo, setEligiendo] = useState(false);
  const [altoPaso, setAltoPaso] = useState(0);
  const logro = usePalabraArmada(l);
  useAvanceLeccion(l, props.avance);
  if (!l.leccion || !l.paso) {
    return (
      <Pizarra style={s.flex} contenido={s.centro}>
        <Tiza tamano={30}>Preparando tu pizarra…</Tiza>
      </Pizarra>
    );
  }
  // En un celular bajo, la letra y los dibujos se achican para que todo quepa en la pizarra.
  const escala = altoPaso ? Math.min(1, Math.max(0.6, altoPaso / 340)) : 1;
  return (
    <View style={s.flex}>
      <Pizarra style={s.flex} contenido={s.flex}>
        <View style={s.flex} onLayout={(e) => setAltoPaso(e.nativeEvent.layout.height)}>
          <Animated.View key={`${l.leccion.id}-${l.paso}-${l.ronda?.objetivo ?? ''}-${l.armado?.word ?? ''}-${l.lectura ?? ''}`} entering={entrar(0)} exiting={FadeOut.duration(120)} style={s.paso}>
            <Paso l={l} escala={escala} />
          </Animated.View>
        </View>
        {logro ? (
          <Animated.View key={logro} entering={ZoomIn.springify().damping(13)} exiting={FadeOut.duration(260)} style={s.logro} pointerEvents="none">
            <Tiza tamano={44}>{logro}</Tiza>
            <View style={s.logroVisto}>
              <Icon name="check" size={26} color="#FFFFFF" />
            </View>
          </Animated.View>
        ) : null}
      </Pizarra>

      <View style={s.abajo}>
        <Escuchar onPress={l.escucharOtraVez} hablando={l.hablando} style={s.escuchar} />
        {l.puedeSeguir ? (
          <Boton
            texto={l.errorGuardado ? 'Guardar otra vez' : 'Seguir'}
            icono={l.errorGuardado ? undefined : 'derecha'}
            onPress={l.seguir}
            cargando={l.guardando}
            style={l.errorGuardado ? s.largo : s.seguir}
          />
        ) : (
          // Sin «Seguir» (mientras se tocan las fichas), «Escuchar» se queda en su lugar.
          <View style={s.seguir} />
        )}
      </View>
      <Enlace texto="Otra letra" etiqueta={`Elegir otra letra. Ahora: ${l.leccion.name}`} onPress={() => setEligiendo(true)} />

      <Hoja visible={eligiendo} onCerrar={() => setEligiendo(false)} titulo="Elige una letra" texto="Puedes repasar las que ya hiciste o seguir con la próxima.">
        <ScrollView style={s.lista} contentContainerStyle={s.rejilla}>
          {l.progreso.elegibles.map((leccion) => {
            const hecha = l.progreso.hechas.includes(leccion.id as LetterLessonId);
            const actual = leccion.id === l.leccion?.id;
            return (
              <Pressable
                key={leccion.id}
                accessibilityRole="button"
                accessibilityLabel={`${leccion.name}${hecha ? ', ya la hiciste' : ', la próxima'}`}
                onPress={() => {
                  setEligiendo(false);
                  l.elegirLeccion(leccion.id as LetterLessonId);
                }}
                style={[s.opcion, hecha ? s.opcionHecha : s.opcionProxima, actual && s.opcionActual]}
              >
                <Text style={s.opcionTexto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {leccion.show[0]}
                </Text>
                {hecha ? <Icon name="check" size={18} color="#2E9E5B" /> : <Text style={s.nueva}>Nueva</Text>}
              </Pressable>
            );
          })}
        </ScrollView>
      </Hoja>
    </View>
  );
}

/** La palabra que se acaba de armar, durante un momento: el logro se ve antes de pasar a la siguiente. */
function usePalabraArmada(l: Leccion): string | null {
  const [logro, setLogro] = useState<string | null>(null);
  const anterior = useRef<{ leccion: string; palabra: string } | null>(null);
  const leccion = l.leccion?.id ?? '';
  const palabra = l.paso === 'arma' ? (l.armado?.word ?? null) : null;
  useEffect(() => {
    const previa = anterior.current;
    anterior.current = palabra ? { leccion, palabra } : null;
    // Cambiar de lección no es un logro, y se lleva el cartel que hubiera.
    if (previa && previa.leccion !== leccion) setLogro(null);
    // Solo avanza de palabra al completarla.
    else if (previa && previa.palabra !== palabra) setLogro(previa.palabra);
  }, [leccion, palabra]);
  // El cartel se va solo, aparte: así ningún cambio lo deja pegado.
  useEffect(() => {
    if (!logro) return;
    const t = setTimeout(() => setLogro(null), 1500);
    return () => clearTimeout(t);
  }, [logro]);
  return logro;
}

/** El paso de la lección en la cápsula de arriba («2/5»): conoce, escucha, encuentra, arma y lee. */
function useAvanceLeccion(l: Leccion, avance: ActivityProps['avance']) {
  const { leccion, paso } = l;
  // Los pasos dependen solo de la lección; las fichas mezcladas no importan aquí.
  const pasos = useMemo(() => (leccion ? ejerciciosDe(leccion, () => 0).pasos.filter((p) => p !== 'fin') : []), [leccion]);
  const total = pasos.length;
  const hecho = paso === 'fin' ? total : paso ? pasos.indexOf(paso) + 1 : 0;
  useEffect(() => {
    if (total && hecho > 0) avance?.({ hecho, total });
  }, [avance, hecho, total]);
}

function Paso({ l, escala }: { l: Leccion; escala: number }) {
  const leccion = l.leccion!;
  // Lo que se achica con la escala: letras y dibujos grandes, sin bajar de `min`; nunca las fichas que se tocan.
  const med = (n: number, min: number) => Math.max(min, Math.round(n * escala));
  switch (l.paso) {
    case 'conoce': {
      const n = leccion.keys.length;
      const dibujo = med(n > 2 ? 60 : n > 1 ? 80 : 108, 60);
      // Cada letra sobre su dibujo cuando hay una por palabra (a sobre agua); si no, la letra arriba y las láminas debajo.
      if (leccion.show.length === n && n > 1) {
        return (
          <View style={s.columnas}>
            {leccion.keys.map((k, i) => (
              <View key={k.word} style={s.columnaLetra}>
                <Tiza tamano={med(n > 2 ? 46 : 60, 44)}>{leccion.show[i]}</Tiza>
                <Lamina dibujo={k.drawing} palabra={k.word} letra={k.letter} tamano={dibujo} inclinar={i % 2 ? 2 : -2} />
              </View>
            ))}
          </View>
        );
      }
      return (
        <View style={s.conoce}>
          <View style={s.letrasGrandes}>
            {leccion.show.map((par) => (
              <Tiza key={par} tamano={med(leccion.show.length > 2 ? 44 : leccion.show.length > 1 ? 60 : 84, 44)}>
                {par}
              </Tiza>
            ))}
          </View>
          <View style={s.laminas}>
            {leccion.keys.map((k, i) => (
              <Lamina key={k.word} dibujo={k.drawing} palabra={k.word} letra={k.letter} tamano={dibujo} inclinar={i % 2 ? 2 : -2} />
            ))}
          </View>
        </View>
      );
    }
    case 'escucha':
      return (
        <View style={s.fichas}>
          {leccion.syllables.map((silaba, i) => (
            <Ficha key={`${silaba}-${i}`} texto={silaba} estado={l.iluminada?.tipo === 'silaba' && l.iluminada.indice === i ? 'iluminada' : 'normal'} onPress={() => l.tocarSilaba(i)} etiqueta={`${silaba}. Toca para oírla`} />
          ))}
        </View>
      );
    case 'encuentra':
      return (
        <View style={s.columna}>
          <View style={s.fichas}>
            {l.fichas.map((f) => (
              <Ficha key={f.id} texto={f.texto} estado={estadoDe(l, f)} onPress={() => l.elegir(f.id)} tamano={36} />
            ))}
          </View>
        </View>
      );
    case 'arma': {
      const armado = l.armado!;
      return (
        <View style={s.columna}>
          {armado.drawing ? <Lamina dibujo={armado.drawing} tamano={med(84, 56)} /> : null}
          <View style={s.huecos} accessibilityLabel={`Llevas: ${l.loArmado.map(({ texto }) => texto).join('') || 'nada todavía'}`}>
            {armado.parts.map((_, i) => {
              const puesta = l.loArmado[i];
              return (
                <View key={i} style={[s.hueco, puesta && s.huecoLleno]}>
                  {puesta ? <Animated.Text entering={entrar(0)} style={s.huecoTexto}>{puesta.texto}</Animated.Text> : null}
                </View>
              );
            })}
          </View>
          <View style={s.fichas}>
            {/* Todas las fichas quedan en su sitio (la usada se apaga) para que nada se corra bajo el dedo. */}
            {armado.fichas.map((f) => (
              <Ficha key={f.id} texto={f.texto} estado={estadoDe(l, f)} onPress={() => l.tocarParte(f.id)} tamano={32} />
            ))}
          </View>
        </View>
      );
    }
    case 'lee':
      return (
        <View style={s.lee}>
          <View style={s.frase}>
            {l.palabrasLectura.map((palabra, i) => {
              const luz = l.iluminada?.tipo === 'palabra' && l.iluminada.indice === i;
              return (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${palabra}. Toca para oírla`} onPress={() => l.tocarPalabra(i)} style={[s.palabraLee, luz && s.palabraLuz]}>
                  <PalabraResaltada palabra={palabra} letras={leccion.graphemes} tamano={palabra.length > 8 ? 34 : 42} colorBase={luz ? color.tinta : LETRAS.tiza} colorLetra={luz ? '#C2461F' : LETRAS.sol} />
                </Pressable>
              );
            })}
          </View>
        </View>
      );
    case 'fin':
      return (
        <View style={s.centro}>
          <Tiza tamano={34}>{l.errorGuardado ? 'No pude guardar tu avance.' : '¡Lección lista!'}</Tiza>
          {l.guardando ? <Tiza tamano={22}>Guardando tu avance…</Tiza> : null}
        </View>
      );
    default:
      return null;
  }
}

function estadoDe(l: Leccion, f: FichaLetra): EstadoFicha {
  if (l.error?.ficha.id === f.id) return 'error';
  if (l.error?.correcta.id === f.id) return 'senalada';
  if (l.loArmado.some((p) => p.id === f.id)) return 'usada';
  return 'normal';
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  paso: { flex: 1, justifyContent: 'center' },
  logro: { position: 'absolute', alignSelf: 'center', top: '30%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(38,76,59,0.94)', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 3, borderColor: LETRAS.sol },
  logroVisto: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2E9E5B', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  conoce: { alignItems: 'center', gap: 14 },
  columnas: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 8 },
  columnaLetra: { flex: 1, alignItems: 'center', gap: 8, maxWidth: 130 },
  letrasGrandes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 22 },
  laminas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  fichas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  columna: { alignItems: 'center', gap: 12 },
  huecos: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  hueco: { minWidth: 72, height: 64, borderRadius: 14, borderWidth: 3, borderStyle: 'dashed', borderColor: LETRAS.tizaSuave, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  huecoLleno: { borderStyle: 'solid', borderColor: LETRAS.sol, backgroundColor: 'rgba(255,197,61,0.12)' },
  huecoTexto: { fontFamily: fuente.titulo, fontSize: 32, color: LETRAS.tiza },
  lee: { flex: 1, justifyContent: 'center' },
  frase: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6 },
  palabraLee: { borderRadius: 14, paddingHorizontal: 8, paddingVertical: 4, minHeight: 64, justifyContent: 'center' },
  palabraLuz: { backgroundColor: '#FFF4D1' },
  // Siempre del alto de «Seguir» con su borde, aunque no esté: así la pizarra no cambia de tamaño entre pasos.
  abajo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 12, minHeight: medida.principal + 7 },
  escuchar: { flexGrow: 1, flexBasis: 120 },
  seguir: { flexGrow: 1.3, flexBasis: 150 },
  // «Guardar otra vez» no cabe junto a «Escuchar» en un celular angosto: va en su propia fila.
  largo: { flexGrow: 1, flexBasis: '100%' },
  lista: { maxHeight: 360 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 8 },
  opcion: { width: 96, minHeight: 72, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 5, paddingHorizontal: 6, gap: 2 },
  opcionHecha: { backgroundColor: '#FBE6BC', borderBottomColor: '#D29A3E' },
  opcionProxima: { backgroundColor: '#FFF4D1', borderBottomColor: '#E2A524', borderWidth: 3, borderColor: LETRAS.sol },
  opcionActual: { borderWidth: 3, borderColor: color.marca },
  opcionTexto: { fontFamily: fuente.titulo, fontSize: 26, color: color.tinta },
  nueva: { fontFamily: fuente.fuerte, fontSize: 14, color: '#8A5A00' },
});
