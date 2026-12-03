import { activityById, type ActivityId, type AvatarConfig, ISLANDS, type IslandId } from '@mundoazul/shared';
import { type ReactNode, useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { horaDicha } from '../../features/actividades/tiempo/comun';
import { ACTIVITY_ICON } from '../../features/juego/activity-icons';
import { CIELO } from '../../world/escena-encuadres';
import {
  Arriba,
  Boton,
  BotonChico,
  Cabecera,
  color,
  colorIsla,
  Etiqueta,
  Fecha,
  Fila,
  fuente,
  Globo,
  medida,
  mezcla,
  Panel,
  Pila,
  Premio,
  Seccion,
  sombra,
  entrar,
  Fondo,
  SobreEscena,
} from '../adn';
import { Icon } from '../icons';
import { LinearGradient } from 'expo-linear-gradient';

/*
 * Hoy: tu personaje en su ciudad te saluda; debajo, en la lámina dorada, lo que toca hoy: tu
 * siguiente paso (una sola acción grande), la agenda del día y los desafíos.
 */

export interface HoyVistaProps {
  avatar: AvatarConfig;
  energia: number | undefined;
  abrirTienda: () => void;
  saludo: string;
  linea: string;
  fecha: string;
  siguientePaso: { activityId: ActivityId; titulo: string; isla: IslandId; minutos: number; energia: number } | null;
  agenda: readonly {
    tipo: 'medicina' | 'cita';
    id: string;
    titulo: string;
    hora: string | null;
    tomada?: boolean;
    tomando?: boolean;
    abrir: () => void;
    tomar?: () => void;
  }[];
  desafios: readonly { activityId: ActivityId; titulo: string; hecho: boolean }[];
  preparando: boolean;
  /** El día de hoy aún no llega del servidor. */
  cargando?: boolean;
  error: string | null;
  empezar: (id: ActivityId) => void;
  /** Tu personaje vivo en Mi ciudad (Escena «hoy»). */
  escena?: ReactNode;
  /** Foto de tu personaje en la isla del siguiente paso (captura «carta»). */
  carta?: ReactNode;
}

const ROJO_MEDICINA = '#E25B6B';

/** «sábado 28 de noviembre» → «Sábado 28»: cabe en una línea junto a la energía. */
function fechaCorta(larga: string): string {
  const [dia = '', numero = ''] = larga.trim().split(/\s+/);
  const corta = `${dia} ${numero}`.trim();
  return corta ? corta.charAt(0).toLocaleUpperCase('es') + corta.slice(1) : larga;
}

export function HoyVista(p: HoyVistaProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const altoEscena = Math.round((width * 400) / 360);
  const desde = Math.round(altoEscena * 0.85);
  const hechos = p.desafios.filter((d) => d.hecho).length;
  // Lo que sube la lámina al desplazar: la escena se aleja, el globo se va y queda tu cabecita.
  const y = useSharedValue(0);
  return (
    <Fondo tono="sol">
      <Cabecera isla="ciudad" alto={altoEscena} veloArriba="rgba(10,28,68,0.18)" y={y}>
        {p.escena}
      </Cabecera>
      <Arriba izquierda={<Fecha texto={fechaCorta(p.fecha)} />} energia={p.energia} onEnergia={p.abrirTienda} />
      <SobreEscena y={y} style={[styles.globo, { top: insets.top + 84, left: width * 0.44 }]}>
        <Globo texto={`${p.saludo} ${p.linea}`} />
      </SobreEscena>

      <Panel desde={desde} colores={['#FFD36B', '#F6B43A']} abajo={130 + insets.bottom} y={y}>
        {p.cargando && !p.siguientePaso ? (
          <Esperando />
        ) : p.siguientePaso ? (
          <Siguiente paso={p.siguientePaso} carta={p.carta} preparando={p.preparando} onEmpezar={() => p.empezar(p.siguientePaso!.activityId)} />
        ) : (
          <Animated.View entering={entrar(1)} style={[styles.siguiente, styles.listo]}>
            <Icon name="check" size={40} color={color.ok} />
            <Text style={styles.listoTexto}>Hoy ya hiciste lo que tocaba. Puedes pasear por tus mundos cuando quieras.</Text>
          </Animated.View>
        )}

        {p.error ? (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <Icon name="alerta" size={26} color={color.peligro} />
            <Text style={styles.errorTexto}>{p.error}</Text>
          </View>
        ) : null}

        <Seccion>Hoy en tu agenda</Seccion>
        <Pila>
          {p.cargando && !p.agenda.length ? null : p.agenda.length ? (
            p.agenda.map((a, k) => (
              <Fila
                key={`${a.tipo}-${a.id}`}
                orden={k + 2}
                icono={a.tipo === 'medicina' ? 'corazon' : 'calendario'}
                tinte={a.tipo === 'medicina' ? ROJO_MEDICINA : colorIsla('tiempo')}
                titulo={a.titulo}
                detalle={[a.hora ? horaDicha(a.hora) : null, a.tipo === 'medicina' ? (a.tomada ? 'Ya la tomaste' : null) : 'Cita'].filter(Boolean).join(' · ')}
                hecha={a.tomada}
                onPress={a.abrir}
                final={a.tomar ? <BotonChico texto={a.tomando ? '…' : 'Ya la tomé'} etiqueta={`Ya tomé ${a.titulo}`} onPress={a.tomar} /> : a.tomada ? 'visto' : 'flecha'}
              />
            ))
          ) : (
            <Fila orden={2} icono="calendario" tinte={colorIsla('tiempo')} titulo="Nada pendiente hoy" detalle="Sin medicinas ni citas para hoy" final="nada" />
          )}
        </Pila>

        {p.desafios.length ? (
          <>
            <Seccion extra={`${hechos} de ${p.desafios.length}`}>Desafíos de hoy</Seccion>
            <Pila>
              {p.desafios.map((d, k) => {
                const a = activityById(d.activityId);
                const isla = ISLANDS.find((i) => i.id === a?.island);
                return (
                  <Fila
                    key={d.activityId}
                    orden={k + 4}
                    icono={ACTIVITY_ICON[d.activityId]}
                    tinte={isla?.color ?? color.marca}
                    titulo={d.titulo}
                    detalle={a ? `${a.minutes} min · ${isla?.name ?? ''}` : undefined}
                    hecha={d.hecho}
                    final={d.hecho ? 'visto' : a ? <Premio valor={a.energy} /> : 'flecha'}
                    onPress={() => p.empezar(d.activityId)}
                  />
                );
              })}
            </Pila>
          </>
        ) : null}
      </Panel>
    </Fondo>
  );
}

/** Mientras llega el día: la tarjeta respira, sin prometer nada. */
function Esperando() {
  const opacidad = useSharedValue(0.55);
  useEffect(() => {
    opacidad.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacidad]);
  const estilo = useAnimatedStyle(() => ({ opacity: opacidad.value }));
  return (
    <Animated.View entering={entrar(1)} style={styles.siguiente} accessible accessibilityLabel="Preparando tu día">
      <Animated.View style={[{ gap: 10 }, estilo]}>
        <View style={[styles.hueso, { width: '45%', height: 18 }]} />
        <View style={[styles.hueso, { width: '70%', height: 32 }]} />
        <View style={[styles.hueso, { width: '100%', height: 72, borderRadius: 999, marginTop: 8 }]} />
      </Animated.View>
    </Animated.View>
  );
}

function Siguiente({ paso, carta, preparando, onEmpezar }: { paso: NonNullable<HoyVistaProps['siguientePaso']>; carta?: ReactNode; preparando: boolean; onEmpezar: () => void }) {
  const tinte = colorIsla(paso.isla);
  const [a, b] = CIELO[paso.isla];
  return (
    <Animated.View entering={entrar(1)} style={styles.siguiente}>
      <View style={styles.siguienteArriba}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.que}>Tu siguiente paso</Text>
          <Text style={styles.nombre} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
            {paso.titulo}
          </Text>
          <View style={styles.meta}>
            <Etiqueta texto={`${paso.minutos} min`} icono="reloj" tinte={tinte} />
            <Premio valor={paso.energia} fondo={mezcla(tinte, 0.84)} />
          </View>
        </View>
        <View style={styles.foto}>
          <LinearGradient colors={[a, b]} style={StyleSheet.absoluteFill} />
          {carta ?? (
            <View style={styles.fotoIcono}>
              <Icon name={ACTIVITY_ICON[paso.activityId]} size={64} />
            </View>
          )}
        </View>
      </View>
      <Boton texto="Empezar" onPress={onEmpezar} cargando={preparando} style={{ marginTop: 14 }} etiqueta={`Empezar ${paso.titulo}`} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  globo: { position: 'absolute', right: medida.margen, zIndex: 5 },
  siguiente: { backgroundColor: '#FFFFFF', borderRadius: 30, padding: 16, borderBottomWidth: 7, borderBottomColor: 'rgba(0,0,0,0.08)', ...sombra.tarjeta },
  siguienteArriba: { flexDirection: 'row', gap: 12 },
  que: { fontFamily: fuente.fuerte, fontSize: 17, color: color.tinta2 },
  nombre: { fontFamily: fuente.titulo, fontSize: 30, lineHeight: 32, letterSpacing: -0.3, color: color.tinta, marginTop: 2, marginBottom: 10 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  foto: { width: 104, height: 112, borderRadius: 22, overflow: 'hidden' },
  fotoIcono: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hueso: { borderRadius: 12, backgroundColor: color.niebla },
  listoTexto: { flex: 1, fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: color.tinta },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 14, borderRadius: medida.radioFila, backgroundColor: color.peligroSuave },
  errorTexto: { flex: 1, fontFamily: fuente.fuerte, fontSize: 18, color: color.peligro },
});
