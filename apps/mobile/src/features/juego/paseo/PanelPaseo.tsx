import type { Activity } from '@mundoazul/shared';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Boton, color, Etiqueta, Fila, fuente, Hoja, medida, Premio, sombra, subirHoja, usePresion } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import { ACTIVITY_ICON } from '../activity-icons';

/*
 * La tarjeta de abajo del paseo, con el ADN: blanca, redonda, con una sola acción grande.
 * Dentro de una isla muestra la actividad elegida (las flechas recorren las demás y «Todas»
 * las abre en una hoja); entre islas, la isla que estás mirando y «Entrar». Elegir nunca
 * empieza nada: empezar es siempre el botón grande.
 */

/** La tarjeta blanca de abajo (también para tu ciudad, sin actividades). */
export function TarjetaPaseo({ children }: { children: ReactNode }) {
  return (
    <Animated.View entering={subirHoja()} style={s.tarjeta}>
      {children}
    </Animated.View>
  );
}

/** Flecha redonda de 64 dp a los costados de la tarjeta. */
function Flecha({ dir, etiqueta, onPress, desactivada }: { dir: 1 | -1; etiqueta: string; onPress: () => void; desactivada?: boolean }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 2, achicar: 0.9 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: Boolean(desactivada) }}
      disabled={desactivada}
      hitSlop={4}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[s.flecha, desactivada && s.apagada, estilo]}>
        <Icon name={dir > 0 ? 'derecha' : 'izquierda'} size={30} color={color.tinta} />
      </Animated.View>
    </Pressable>
  );
}

/** Puntitos: cuál de cuántas (la elegida es una píldora del color de la isla). */
function Puntos({ total, actual, tinte }: { total: number; actual: number; tinte: string }) {
  if (total < 2) return null;
  return (
    <View style={s.puntos} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[s.punto, i === actual && [s.puntoActual, { backgroundColor: tinte }]]} />
      ))}
    </View>
  );
}

export function PanelActividades({
  actividades,
  elegida,
  tinte,
  hechas,
  pendientes,
  listaAbierta,
  onLista,
  onElegir,
  onPaso,
  onEmpezar,
}: {
  actividades: readonly Activity[];
  elegida: number | null;
  tinte: string;
  hechas: ReadonlySet<string>;
  pendientes: ReadonlySet<string>;
  listaAbierta: boolean;
  onLista: (abierta: boolean) => void;
  onElegir: (indice: number) => void;
  onPaso: (dir: 1 | -1) => void;
  onEmpezar: (actividad: Activity) => void;
}) {
  const { height } = useWindowDimensions();
  const indice = elegida ?? 0;
  const actividad = actividades[indice];
  if (!actividad) return null;
  const varias = actividades.length > 1;
  const hecha = hechas.has(actividad.id);
  return (
    <TarjetaPaseo>
      <View style={s.fila}>
        {varias ? <Flecha dir={-1} etiqueta="Actividad anterior" onPress={() => onPaso(-1)} /> : null}
        <Animated.View key={actividad.id} entering={FadeIn.duration(220)} style={s.centro} accessible accessibilityLabel={describir(actividad, indice, actividades.length, hechas, pendientes)}>
          {/* Sin ficha: el ícono ya está en la marca elegida de la isla, y el nombre necesita el ancho. */}
          <View style={s.textos}>
            <Text style={s.titulo} numberOfLines={2}>
              {actividad.title}
            </Text>
            <View style={s.meta}>
              <Etiqueta texto={`${actividad.minutes} min`} tinte={tinte} />
              {hecha ? (
                <View style={s.hecha}>
                  <Icon name="check" size={18} color={color.okTexto} />
                  <Text style={s.hechaTexto}>Hecha hoy</Text>
                </View>
              ) : (
                <Premio valor={actividad.energy} />
              )}
            </View>
          </View>
        </Animated.View>
        {varias ? <Flecha dir={1} etiqueta="Actividad siguiente" onPress={() => onPaso(1)} /> : null}
      </View>
      {pendientes.has(actividad.id) && !hecha ? (
        <View style={s.hoy}>
          <Icon name="objetivos" size={18} color="#8A5A00" />
          <Text style={s.hoyTexto}>Desafío de hoy</Text>
        </View>
      ) : null}
      <Puntos total={actividades.length} actual={indice} tinte={tinte} />
      <View style={s.acciones}>
        <Boton texto="Empezar" icono="derecha" onPress={() => onEmpezar(actividad)} style={s.flex} />
        {varias ? (
          <Boton texto="Todas" variante="suave" icono="lista" onPress={() => onLista(true)} etiqueta="Ver todas las actividades de esta isla" style={s.todas} />
        ) : null}
      </View>

      <Hoja visible={listaAbierta} onCerrar={() => onLista(false)} titulo="Actividades de esta isla" texto="Elige una y tu personaje camina hasta ahí.">
        <ScrollView style={{ maxHeight: height * 0.5 }} contentContainerStyle={s.lista}>
          {actividades.map((a, i) => (
            <Fila
              key={a.id}
              orden={i}
              titulo={a.title}
              detalle={`${a.minutes} min · ${a.short}`}
              icono={ACTIVITY_ICON[a.id]}
              tinte={tinte}
              hecha={hechas.has(a.id)}
              final={i === indice ? 'nada' : 'flecha'}
              style={i === indice ? { borderWidth: 3, borderColor: tinte } : undefined}
              onPress={() => {
                onElegir(i);
                onLista(false);
              }}
            />
          ))}
        </ScrollView>
      </Hoja>
    </TarjetaPaseo>
  );
}

function describir(a: Activity, i: number, n: number, hechas: ReadonlySet<string>, pendientes: ReadonlySet<string>): string {
  const estado = hechas.has(a.id) ? 'Ya la hiciste hoy.' : pendientes.has(a.id) ? 'Es un desafío de hoy.' : '';
  return `Elegida: ${a.title}, ${i + 1} de ${n}. ${a.short} ${a.minutes} minutos. ${estado}`.trim();
}

/** Entre islas: flechas para cambiar de isla y «Entrar» (el nombre ya está arriba, en grande). */
export function PanelIslas({
  nombre,
  tinte,
  dormida,
  casa,
  indice,
  total,
  ocupado,
  desafios,
  onIr,
  onEntrar,
  onDesafios,
}: {
  nombre: string;
  tinte: string;
  dormida: boolean;
  casa: boolean;
  indice: number;
  total: number;
  ocupado: boolean;
  desafios: { hechos: number; total: number };
  onIr: (dir: 1 | -1) => void;
  onEntrar: () => void;
  onDesafios: () => void;
}) {
  return (
    <TarjetaPaseo>
      <View style={s.fila}>
        <Flecha dir={-1} etiqueta="Isla anterior" onPress={() => onIr(-1)} desactivada={indice === 0} />
        <Boton
          texto={dormida ? 'Aún duerme' : 'Entrar'}
          icono={dormida ? 'candado' : casa ? 'casa' : 'portal'}
          variante={dormida ? 'suave' : 'principal'}
          etiqueta={dormida ? `${nombre} aún duerme: se despierta cuando avances en las otras islas` : `Entrar a ${nombre}`}
          onPress={onEntrar}
          cargando={ocupado}
          style={s.flex}
        />
        <Flecha dir={1} etiqueta="Isla siguiente" onPress={() => onIr(1)} desactivada={indice === total - 1} />
      </View>
      <Puntos total={total} actual={indice} tinte={tinte} />
      {desafios.total ? (
        <Boton
          texto={desafios.hechos === desafios.total ? '¡Desafíos de hoy listos!' : `Desafíos de hoy: ${desafios.hechos} de ${desafios.total}`}
          variante="suave"
          icono="objetivos"
          alto={56}
          onPress={onDesafios}
        />
      ) : null}
    </TarjetaPaseo>
  );
}

/** En tu ciudad no hay actividades: la tarjeta lleva a los desafíos de hoy. */
export function PanelCiudad({ desafios, onDesafios }: { desafios: { hechos: number; total: number }; onDesafios: () => void }) {
  return (
    <TarjetaPaseo>
      <Boton
        texto={desafios.total ? `Desafíos de hoy: ${desafios.hechos} de ${desafios.total}` : 'Desafíos de hoy'}
        variante="suave"
        icono="objetivos"
        onPress={onDesafios}
      />
    </TarjetaPaseo>
  );
}

const s = StyleSheet.create({
  tarjeta: { backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 14, gap: 12, ...sombra.tarjeta },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  centro: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  textos: { flex: 1, minWidth: 0, gap: 6 },
  titulo: { fontFamily: fuente.titulo, fontSize: 23, lineHeight: 27, color: color.tinta },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  hecha: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 10, borderRadius: medida.pildora, backgroundColor: color.okSuave },
  hechaTexto: { fontFamily: fuente.fuerte, fontSize: 16, color: color.okTexto },
  hoy: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingHorizontal: 12, height: 32, borderRadius: medida.pildora, backgroundColor: color.premio },
  hoyTexto: { fontFamily: fuente.fuerte, fontSize: 16, color: '#8A5A00' },
  flecha: { width: 56, height: 64, borderRadius: 20, backgroundColor: color.niebla, alignItems: 'center', justifyContent: 'center' },
  apagada: { opacity: 0.4 },
  puntos: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.linea },
  puntoActual: { width: 22 },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  todas: { minWidth: 112 },
  lista: { gap: 10, paddingBottom: 6 },
});
