import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefersReducedMotion } from '../../lib/feedback';
import { Anillo, Arriba, color, fuente, sombra, Volver } from '../adn';
import { Icon, type IconName } from '../icons';
import { Cartel } from '../mapa-letras/Cartel';
import { Clase, type ClaseNivel, type Personaje } from '../mapa-letras/Clase';
import { Nivel, TAM_ACTUAL, type EstadoNivel } from '../mapa-letras/Nivel';
import { CASTILLO, TRAMOS, tramoDe } from '../mapa-letras/tramos';
import { ALTO_MAPA, CIELO_MAPA, PUNTOS_NIVEL, TROZOS_MAPA } from '../mapa-letras/trozos';

/*
 * El Reino de las Letras como un mapa de niveles: un solo paisaje largo que se sube con el dedo
 * (desierto, volcán, glaciar, islas del cielo y el castillo), hecho de letras: cactus con forma de
 * letra, letras enterradas, palabras de lava, sílabas de hielo, libros que vuelan. Cada ficha es un
 * nivel; tu personaje espera parado en el tuyo. Al tocarlo baja la pizarra y te lo explica.
 */

export interface NivelMapa {
  numero: number;
  estado: EstadoNivel;
  titulo?: string | undefined;
  icono?: IconName | undefined;
}

export interface MapaLetrasVistaProps {
  niveles: readonly NivelMapa[];
  /** Índice (base cero) del nivel que toca, o null si ya hizo todos los que hay. */
  actual: number | null;
  hechos: number;
  reales: number;
  /** Ya llegó el progreso (antes no se centra el mapa ni se celebra nada). */
  listo: boolean;
  /** La pantalla está a la vista (si no, tu personaje 3D no se monta). */
  visible: boolean;
  clase: ClaseNivel | null;
  hablando: boolean;
  /** Lo que dice tu personaje sobre el mapa, junto a un nivel. */
  globo: { numero: number; texto: string; key: number } | null;
  sacudir: { numero: number; key: number } | null;
  /** Cambia cuando se acaba de ganar un nivel: la ficha salta y tu personaje camina al siguiente. */
  avance: { de: number; key: number } | null;
  tocar: (numero: number) => void;
  cerrar: () => void;
  empezar: () => void;
  energia: number | undefined;
  abrirTienda: () => void;
  volver: () => void;
  pasear: () => void;
  personaje?: Personaje | undefined;
}

const ARENA = '#E9C98A';
/** Tu personaje vuelve al mapa este rato después de que se cierra la pizarra o vuelves a la pantalla. */
const APARECER_YO = 450;
/** Una vez que tu personaje ya se ve en el nivel anterior, un respiro antes de caminar al siguiente. */
const ESPERA_CAMINAR = 300;
const NUBES: readonly (readonly [number, number])[] = [[-0.11, 0.33], [0.39, 0.29], [0.69, 0.42], [0.11, 0.53], [0.64, 0.64]];

export function MapaLetrasVista(p: MapaLetrasVistaProps) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const tope = insets.top + 150;
  const bajo = 96 + insets.bottom + 40;
  const alto = tope + ALTO_MAPA * W + bajo;
  const donde = useCallback((i: number) => {
    const q = PUNTOS_NIVEL[Math.max(0, Math.min(PUNTOS_NIVEL.length - 1, i))]!;
    return { x: q[0] * W, y: tope + q[1] * W };
  }, [W, tope]);
  const ultimoReal = Math.max(0, p.reales - 1);
  const miNivel = p.actual ?? ultimoReal;

  /* Desplazamiento: al llegar se centra en tu nivel; si te alejas, aparece «Tu nivel». */
  const scroll = useRef<ScrollViewInstance>(null);
  const centrado = useRef(false);
  const [mira, setMira] = useState<{ y: number } | null>(null);
  const centrar = useCallback((i: number, animado: boolean) => {
    scroll.current?.scrollTo({ y: Math.max(0, Math.min(alto - H, donde(i).y - H * 0.58)), animated: animado });
  }, [alto, H, donde]);
  useEffect(() => {
    if (!p.listo || centrado.current) return;
    centrado.current = true;
    requestAnimationFrame(() => centrar(miNivel, false));
  }, [p.listo, miNivel, centrar]);
  const alDesplazar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    setMira((m) => (m && Math.abs(m.y - y) < 40 ? m : { y }));
  };
  const yMio = donde(miNivel).y;
  const fuera = mira ? (yMio < mira.y + 150 ? 'arriba' : yMio > mira.y + H - 190 ? 'abajo' : null) : null;

  /*
   * Tu personaje, parado en tu nivel. Cuando ganas uno, el progreso llega mientras el mapa está
   * oculto bajo la actividad: se queda en el nivel anterior y, al volver (`p.avance`), aparece ahí y
   * camina a la vista, con un saltito, hasta el siguiente.
   */
  const yoX = useSharedValue(0);
  const yoY = useSharedValue(0);
  const salto = useSharedValue(0);
  const [gesto, setGesto] = useState<{ kind: 'wave' | 'cheer' | 'idle'; key: number }>({ kind: 'wave', key: 1 });
  const enDonde = useRef<number | null>(null);
  useEffect(() => {
    if (!p.listo) return;
    const ahora = enDonde.current;
    if (ahora === null || ahora > miNivel || prefersReducedMotion()) enDonde.current = miNivel;
    const q = donde(enDonde.current ?? miNivel);
    yoX.value = q.x;
    yoY.value = q.y;
  }, [p.listo, miNivel, donde, yoX, yoY]);
  /*
   * Un solo lienzo 3D a la vez: el de tu personaje en el mapa se quita en el mismo render en que baja
   * la pizarra (que trae el suyo) o se va la pantalla, y vuelve un ratito después.
   */
  const [conYo, setConYo] = useState(false);
  const yoPuede = p.visible && !p.clase;
  useEffect(() => {
    if (!yoPuede) {
      setConYo(false);
      return;
    }
    const id = setTimeout(() => setConYo(true), APARECER_YO);
    return () => clearTimeout(id);
  }, [yoPuede]);
  /* Su lienzo tarda en dibujar el primer cuadro: la caminata espera a que ya se vea. */
  const [yoSeVe, setYoSeVe] = useState(false);
  const dibujado = useRef(false);
  const alDibujar = useCallback(() => {
    if (dibujado.current) return;
    dibujado.current = true;
    setYoSeVe(true);
  }, []);
  useEffect(() => {
    if (conYo && yoPuede) return;
    dibujado.current = false;
    setYoSeVe(false);
  }, [conYo, yoPuede]);

  const caminarA = useRef<number | null>(null);
  const caminar = useCallback(() => {
    const hasta = caminarA.current;
    if (hasta === null) return;
    caminarA.current = null;
    enDonde.current = hasta;
    const destino = donde(hasta);
    const curva = { duration: 780, easing: Easing.bezier(0.45, 0.05, 0.4, 1) };
    yoX.value = withDelay(ESPERA_CAMINAR, withTiming(destino.x, curva));
    yoY.value = withDelay(ESPERA_CAMINAR, withTiming(destino.y, curva));
    salto.value = withDelay(ESPERA_CAMINAR, withSequence(withTiming(-46, { duration: 390, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 390, easing: Easing.in(Easing.quad) })));
  }, [donde, yoX, yoY, salto]);
  const celebrado = useRef(0);
  useEffect(() => {
    if (!p.avance || celebrado.current === p.avance.key) return;
    celebrado.current = p.avance.key;
    centrar(miNivel, true);
    setGesto((g) => ({ kind: 'cheer', key: g.key + 1 }));
    if (enDonde.current === miNivel) return;
    caminarA.current = miNivel;
    if (yoSeVe) caminar();
  }, [p.avance, miNivel, centrar, yoSeVe, caminar]);
  useEffect(() => {
    if (yoSeVe) caminar();
  }, [yoSeVe, caminar]);
  const estiloYo = useAnimatedStyle(() => ({ transform: [{ translateX: yoX.value - 36 }, { translateY: yoY.value - TAM_ACTUAL / 2 - 82 + salto.value }] }));

  // Las fichas son `memo`: el toque les llega siempre con la misma identidad.
  const tocarAhora = useRef(p.tocar);
  tocarAhora.current = p.tocar;
  const tocar = useCallback((numero: number) => tocarAhora.current(numero), []);

  const saltar = (numero: number) => (p.avance && (p.avance.de + 1 === numero || p.avance.de + 2 === numero) ? p.avance.key : 0);
  const fichas = useMemo(() => p.niveles.map((n, i) => {
    const { x, y } = donde(i);
    return { n, i, x, y };
  }), [p.niveles, donde]);

  return (
    <View style={{ flex: 1, backgroundColor: CIELO_MAPA }}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        onScroll={alDesplazar}
        scrollEventThrottle={120}
        contentContainerStyle={{ height: alto }}
      >
        <View style={{ height: alto, width: W }}>
          {/* El paisaje: trozos que encajan exacto uno sobre otro. */}
          <View style={[styles.arena, { top: tope + ALTO_MAPA * W - 4, height: bajo + 4 }]} />
          {TROZOS_MAPA.reduce<{ y: number; vistas: ReactNode[] }>((acc, t) => {
            acc.vistas.push(<Image key={t.nombre} source={t.fuente} fadeDuration={0} style={{ position: 'absolute', left: 0, top: tope + acc.y * W, width: W, height: t.alto * W }} />);
            acc.y += t.alto;
            return acc;
          }, { y: 0, vistas: [] }).vistas}
          {NUBES.map(([x, y], k) => <Nube key={k} x={x * W} y={insets.top + y * 150} demora={k * 1700} />)}

          {[...TRAMOS, CASTILLO].map((t) => <Cartel key={t.nombre} tramo={t} top={tope + t.y * W} />)}

          {fichas.map(({ n, i, x, y }) => (
            <View key={n.numero} style={[styles.ficha, { left: x, top: y, zIndex: n.estado === 'actual' ? 3 : 2 }]}>
              <View style={{ transform: [{ translateX: -(n.estado === 'actual' ? TAM_ACTUAL : 62) / 2 }, { translateY: -(n.estado === 'actual' ? TAM_ACTUAL : 62) / 2 }] }}>
                <Nivel
                  numero={n.numero}
                  estado={n.estado}
                  tramo={tramoDe(i)}
                  icono={n.icono}
                  titulo={n.titulo}
                  sacudir={p.sacudir?.numero === n.numero ? p.sacudir.key : 0}
                  saltar={saltar(n.numero)}
                  onPress={tocar}
                />
              </View>
            </View>
          ))}

          {!conYo || !yoPuede || !p.personaje ? null : (
            <Animated.View pointerEvents="none" style={[styles.yo, estiloYo]}>
              {p.personaje({ alto: 100, gesto, alDibujar })}
            </Animated.View>
          )}

          {p.globo ? <GloboMapa key={p.globo.key} texto={p.globo.texto} punto={donde(p.globo.numero - 1)} sobre={p.globo.numero - 1 === p.actual ? 128 : 46} ancho={W} alto={alto} /> : null}
        </View>
      </ScrollView>

      <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.9)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} style={[styles.velo, { height: insets.top + 132 }]} />
      <Arriba izquierda={<Volver onPress={p.volver} />} energia={p.energia} onEnergia={p.abrirTienda} />
      <View pointerEvents="none" style={[styles.progreso, { top: insets.top + 80 }]} accessible accessibilityLabel={`Reino de las Letras: ${p.hechos} de ${p.reales} niveles hechos`}>
        <Anillo valor={p.reales ? p.hechos / p.reales : 0} tinte="#F6B800" tam={38} grosor={5} texto={String(p.hechos)} />
        <View>
          <Text style={styles.progresoChico}>Leer y escribir</Text>
          <Text style={styles.progresoTitulo}>Reino de las Letras</Text>
        </View>
      </View>

      <View pointerEvents="box-none" style={[styles.abajo, { bottom: 96 + insets.bottom + 46 }]}>
        <Pressable onPress={p.pasear} style={styles.pildora} accessibilityRole="button" accessibilityLabel="Pasear por la isla">
          <Icon name="portal" size={26} />
          <Text style={styles.pildoraTexto}>Pasear</Text>
        </Pressable>
        {fuera && !p.clase ? (
          <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)}>
            <Pressable onPress={() => centrar(miNivel, true)} style={styles.pildora} accessibilityRole="button" accessibilityLabel="Ir a tu nivel">
              <View style={styles.pildoraNivel}><Text style={styles.pildoraNivelTexto}>{miNivel + 1}</Text></View>
              <Text style={styles.pildoraTexto}>Tu nivel {fuera === 'arriba' ? '↑' : '↓'}</Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>

      <Clase clase={p.clase} personaje={p.personaje} hablando={p.hablando} cerrar={p.cerrar} empezar={p.empezar} />
    </View>
  );
}

/** Globito de tu personaje sobre el mapa, con su colita hacia el nivel. */
function GloboMapa({ texto, punto, sobre, ancho, alto }: { texto: string; punto: { x: number; y: number }; sobre: number; ancho: number; alto: number }) {
  const w = Math.min(250, ancho - 24);
  const left = Math.max(12, Math.min(ancho - w - 12, punto.x - w / 2));
  return (
    <Animated.View
      entering={prefersReducedMotion() ? FadeIn : ZoomIn.springify().damping(15)}
      exiting={FadeOut.duration(150)}
      pointerEvents="none"
      style={[styles.globo, { left, width: w, bottom: alto - (punto.y - sobre) }]}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.globoTexto}>{texto}</Text>
      <View style={[styles.globoCola, { left: Math.max(16, Math.min(w - 34, punto.x - left - 9)) }]} />
    </Animated.View>
  );
}

function Nube({ x, y, demora }: { x: number; y: number; demora: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = setTimeout(() => { t.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true); }, demora);
    return () => { clearTimeout(id); cancelAnimation(t); };
  }, [t, demora]);
  const mover = useAnimatedStyle(() => ({ transform: [{ translateX: 14 * t.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.nube, { left: x, top: y }, mover]}>
      <View style={[styles.nubeBola, { width: 62, height: 62, left: 16, top: -30 }]} />
      <View style={[styles.nubeBola, { width: 46, height: 46, left: 62, top: -20 }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  arena: { position: 'absolute', left: 0, right: 0, backgroundColor: ARENA },
  ficha: { position: 'absolute', width: 0, height: 0, overflow: 'visible' },
  yo: { position: 'absolute', left: 0, top: 0, width: 72, height: 100, zIndex: 4 },
  velo: { position: 'absolute', left: 0, right: 0, top: 0 },
  progreso: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 999, paddingLeft: 6, paddingRight: 16, paddingVertical: 5, ...sombra.suave,
  },
  progresoChico: { fontFamily: fuente.fuerte, fontSize: 12, lineHeight: 14, color: color.tinta2 },
  progresoTitulo: { fontFamily: fuente.titulo, fontSize: 16, lineHeight: 19, color: color.tinta },
  abajo: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pildora: {
    height: 56, borderRadius: 999, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 9, paddingRight: 16,
    shadowColor: '#0E1B3D', shadowOpacity: 0.22, shadowRadius: 11, shadowOffset: { width: 0, height: 10 }, elevation: 6,
  },
  pildoraTexto: { fontFamily: fuente.titulo, fontSize: 17, color: color.tinta },
  pildoraNivel: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2F63F0', borderWidth: 3, borderColor: '#FFD25A', alignItems: 'center', justifyContent: 'center' },
  pildoraNivelTexto: { fontFamily: fuente.titulo, fontSize: 17, color: '#FFFFFF' },
  globo: { position: 'absolute', backgroundColor: '#FFFFFF', borderRadius: 22, paddingVertical: 12, paddingHorizontal: 15, zIndex: 5, ...sombra.tarjeta },
  globoTexto: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 24, color: color.tinta },
  globoCola: { position: 'absolute', bottom: -8, width: 18, height: 18, backgroundColor: '#FFFFFF', borderRadius: 3, transform: [{ rotate: '45deg' }] },
  nube: { position: 'absolute', width: 130, height: 44, borderRadius: 999, backgroundColor: '#FFFFFF', opacity: 0.95 },
  nubeBola: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF' },
});
