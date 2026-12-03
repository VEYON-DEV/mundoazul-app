import { LETTER_READING_ROUNDS } from '@mundoazul/shared';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Boton } from '../../../ui/adn';
import { DibujoLetra } from '../../../ui/illustrations/letras';
import type { ActivityProps } from '../types';
import type { ModoLectura } from './lectura-modelo';
import { Chinche, Escuchar, Ficha, Lamina, Pizarra, Tiza } from './pizarra';
import { useLectura } from './use-lectura';

/*
 * Lee y elige / Completa la palabra: la palabra grande en la pizarra (con su dibujo, si falta una
 * letra) y debajo las tres opciones, cada una de un tercio del ancho. Abajo, «Escuchar». Qué
 * palabra va se ve en la cápsula de arriba.
 */

export function LeeYElige(props: ActivityProps) {
  return <Lectura modo="lee-y-elige" {...props} />;
}

export function CompletaPalabra(props: ActivityProps) {
  return <Lectura modo="completa-palabra" {...props} />;
}

const ESPACIO = 10;
/** Aire alrededor de las opciones para que el anillo de la elegida no se corte en el borde. */
const AIRE = 5;
/** Lo que la pizarra ocupa además de su contenido: canto, marco y margen de la tabla. */
const MARCO_PIZARRA = 50;

function Lectura({ modo, ...props }: ActivityProps & { modo: ModoLectura }) {
  const juego = useLectura(modo, props);
  const { ronda, puedeElegir } = juego;
  const { avance } = props;
  const hecho = Math.min(juego.hechas + 1, LETTER_READING_ROUNDS);
  const enJuego = Boolean(ronda) || juego.esFin;
  useEffect(() => {
    if (enJuego) avance?.({ hecho, total: LETTER_READING_ROUNDS });
  }, [avance, enJuego, hecho]);

  // Las tarjetas y el dibujo crecen con el espacio que hay, sin pasarse.
  const [caja, setCaja] = useState({ ancho: 0, alto: 0 });
  const tercio = caja.ancho ? (caja.ancho - AIRE * 2 - ESPACIO * 2) / 3 : 96;
  const conDibujos = Boolean(ronda?.opciones.some(({ dibujo }) => dibujo));
  const dibujoOpcion = Math.round(entre(tercio - 30, 56, 110));
  const altoOpcion = conDibujos ? dibujoOpcion + 44 : Math.round(entre(tercio - 8, 96, 120));
  const palabra = ronda ? tamanoPalabra(ronda.palabra, Boolean(ronda.hueco)) : 48;
  // Debajo de la pizarra: el hueco, el aire de las opciones y las opciones.
  const libre = caja.alto - altoOpcion - AIRE - 12 - MARCO_PIZARRA - Math.round(palabra * 1.15) - 12;
  const dibujoPizarra = Math.round(caja.alto ? entre(libre - 22, 64, 132) : 80);

  const aviso = juego.errorGuardado ? 'No pude guardar tu avance.' : juego.esFin ? 'Guardando tu avance…' : 'Preparando tu pizarra…';
  return (
    <View style={s.actividad}>
      {/* Con letra grande puede no caber: entonces baja. */}
      <ScrollView style={s.flex} contentContainerStyle={s.lleno} onLayout={(e) => setCaja({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}>
        <Pizarra style={s.pizarra} contenido={s.contenido}>
          {ronda ? (
            <>
              {ronda.hueco ? (
                <View accessible accessibilityLabel={`Dibujo de ${ronda.palabra}`}>
                  <Lamina dibujo={ronda.dibujo} tamano={dibujoPizarra} />
                </View>
              ) : null}
              {puedeElegir && ronda.hueco ? (
                <Hueco palabra={ronda.hueco} letras={ronda.correcta.length} tamano={palabra} />
              ) : (
                <Tiza tamano={palabra} ajustar>
                  {ronda.palabra}
                </Tiza>
              )}
            </>
          ) : (
            <Tiza tamano={28}>{aviso}</Tiza>
          )}
        </Pizarra>
        {ronda ? (
          <View style={s.opciones}>
            {ronda.opciones.map(({ id, texto, dibujo }) => {
              const estado = juego.estadoFicha(id);
              const etiqueta = dibujo ? `Dibujo de ${texto}` : texto;
              return (
                <Ficha
                  key={`${juego.hechas}-${id}`}
                  texto={texto}
                  estado={estado}
                  etiqueta={estado === 'senalada' ? `${etiqueta}, respuesta señalada` : etiqueta}
                  onPress={puedeElegir ? () => juego.elegir(id) : undefined}
                  tamano={52}
                  alto={altoOpcion}
                  papel={Boolean(dibujo)}
                  elegida={estado === 'iluminada' || estado === 'error'}
                  style={s.opcion}
                >
                  {dibujo ? (
                    <>
                      <Chinche />
                      <DibujoLetra id={dibujo} size={dibujoOpcion} />
                    </>
                  ) : null}
                </Ficha>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
      <View style={s.abajo}>
        <Escuchar hablando={juego.hablando} onPress={juego.escucharOtraVez} style={juego.errorGuardado ? s.escucharFila : s.escucharSola} />
        {juego.errorGuardado ? <Boton texto="Guardar otra vez" onPress={juego.guardar} style={s.largo} /> : null}
      </View>
    </View>
  );
}

function entre(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor));
}

/** La palabra lo más grande que entra en la pizarra; si va con dibujo, un poco menos. */
function tamanoPalabra(palabra: string, conDibujo: boolean): number {
  const letras = [...palabra].length;
  if (conDibujo) return letras <= 4 ? 60 : letras <= 6 ? 54 : 46;
  return letras <= 4 ? 76 : letras <= 6 ? 62 : 52;
}

/** La palabra con su hueco: un recuadro de tiza punteado donde va la letra que falta. */
function Hueco({ palabra, letras, tamano }: { palabra: string; letras: number; tamano: number }) {
  const [antes = '', despues = ''] = palabra.split('_');
  return (
    <View style={s.hueco} accessible accessibilityLabel={`${antes}, falta una letra, ${despues}`}>
      {antes ? <Tiza tamano={tamano}>{antes}</Tiza> : null}
      <View style={[s.recuadro, { width: Math.round(tamano * (0.45 + letras * 0.55)), height: Math.round(tamano * 1.1) }]} />
      {despues ? <Tiza tamano={tamano}>{despues}</Tiza> : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  actividad: { flex: 1, gap: 12 },
  // La pizarra y las opciones llenan la tarjeta; si no caben, la tarjeta baja.
  lleno: { flexGrow: 1, gap: 12 - AIRE },
  pizarra: { flexGrow: 1 },
  contenido: { gap: 12, alignItems: 'center', justifyContent: 'center' },
  opciones: { flexDirection: 'row', gap: ESPACIO, padding: AIRE },
  opcion: { flex: 1 },
  abajo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 },
  escucharSola: { minWidth: 210 },
  escucharFila: { flexGrow: 1, flexBasis: 130 },
  // «Guardar otra vez» no cabe junto a «Escuchar» en un celular angosto: va en su propia fila.
  largo: { flexGrow: 1, flexBasis: '100%' },
  hueco: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  recuadro: { borderRadius: 10, borderWidth: 3, borderStyle: 'dashed', borderColor: 'rgba(247,243,230,0.85)', backgroundColor: 'rgba(247,243,230,0.08)' },
});
