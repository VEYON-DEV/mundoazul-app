import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeInRight, ZoomIn, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LETRAS } from '../../features/actividades/letras/pizarra';
import { prefersReducedMotion } from '../../lib/feedback';
import { Boton, color, fuente, sombra } from '../adn';

/*
 * La clase de un nivel: el mapa se oscurece y baja una pizarra con lo que vas a hacer. Tu personaje,
 * flotando a un lado, te lo cuenta en voz alta (para avanzar no hace falta leer nada).
 */

export interface ClaseNivel {
  numero: number;
  titulo: string;
  minutos: number;
  /** Lo que tu personaje dice al presentar el nivel (y va en su globito). */
  intro: string;
  /** Lo que va escrito en grande con tiza. */
  grande: string;
  palabras: readonly string[];
  pasos: readonly string[];
  /** Ya lo hizo alguna vez: se repasa. */
  repaso: boolean;
  /** Ya lo hizo hoy. */
  hechaHoy: boolean;
}

/**
 * Tu personaje dibujado por quien usa la vista (la pantalla no sabe de 3D). `alDibujar` se llama en
 * cada cuadro ya dibujado: el primero dice que ya se ve.
 */
export type Personaje = (p: {
  alto: number;
  gesto: { kind: 'talk' | 'wave' | 'cheer' | 'idle'; key: number };
  alDibujar?: (() => void) | undefined;
}) => ReactNode;

interface Props {
  clase: ClaseNivel | null;
  personaje?: Personaje | undefined;
  hablando: boolean;
  cerrar: () => void;
  empezar: () => void;
}

const TIZAS = ['#FFFFFF', '#FDE68A', '#F9A8D4'];

/*
 * Va como capa encima de la pantalla (no en un Modal: dentro de un Modal de Android el lienzo 3D de
 * tu personaje no se dibuja). Quien la muestra esconde la barra de abajo mientras está abierta.
 */
export function Clase({ clase, personaje, hablando, cerrar, empezar }: Props) {
  const insets = useSafeAreaInsets();
  const abierta = clase !== null;
  useEffect(() => {
    if (!abierta) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { cerrar(); return true; });
    return () => sub.remove();
  }, [abierta, cerrar]);
  if (!clase) return null;
  return (
    <View style={styles.todo}>
      <Oscuro cerrar={cerrar} />
      <View pointerEvents="box-none" style={[styles.columna, { paddingTop: insets.top + 26, paddingBottom: insets.bottom + 22 }]}>
        <Animated.View entering={prefersReducedMotion() ? FadeIn : FadeInDown.springify().damping(15).stiffness(170)}>
          <Pizarra clase={clase} />
        </Animated.View>
        <View pointerEvents="none" style={styles.medio}>
          <Animated.View entering={prefersReducedMotion() ? FadeIn : ZoomIn.delay(280).springify().damping(15)} style={styles.globoCaja}>
            <View style={styles.globo}>
              <Text style={styles.globoTexto} maxFontSizeMultiplier={1.3}>{clase.intro}</Text>
              <View style={styles.cola} />
            </View>
          </Animated.View>
          <Animated.View entering={prefersReducedMotion() ? FadeIn : FadeInRight.delay(120).springify().damping(14)}>
            <Flota personaje={personaje} hablando={hablando} />
          </Animated.View>
        </View>
        <Animated.View entering={FadeInDown.delay(380).duration(300)} style={styles.botones}>
          <Boton texto="Ahora no" variante="claro" onPress={cerrar} style={{ flex: 1 }} />
          <Boton texto={clase.repaso ? 'Repasar' : 'Empezar'} icono="derecha" onPress={empezar} style={{ flex: 1.3 }} />
        </Animated.View>
      </View>
    </View>
  );
}

function Pizarra({ clase }: { clase: ClaseNivel }) {
  const largo = clase.grande.length;
  const tam = largo <= 4 ? 84 : largo <= 9 ? 50 : 36;
  return (
    <View accessible accessibilityLabel={`Nivel ${clase.numero}: ${clase.titulo}. ${clase.grande}. ${clase.palabras.join(', ')}`}>
      <View style={styles.marco}>
        <LinearGradient colors={LETRAS.pizarra} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.tabla}>
          <View style={styles.cab}>
            <Text style={styles.cabTexto}>Nivel {clase.numero}</Text>
            <Text style={[styles.cabTexto, clase.repaso && { color: '#A7F3C0' }]}>
              {clase.hechaHoy ? '✓ Hoy ya lo hiciste' : clase.repaso ? '✓ Ya lo hiciste' : `${clase.minutos} min`}
            </Text>
          </View>
          <Text style={[styles.tiza, { fontSize: tam, lineHeight: Math.round(tam * 1.12) }]} numberOfLines={2} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
            {clase.grande}
          </Text>
          {clase.palabras.length ? <Text style={styles.palabras} maxFontSizeMultiplier={1.2}>{clase.palabras.join('  ·  ')}</Text> : null}
          <View style={styles.pasos}>
            {clase.pasos.map((p, k) => (
              <View key={p} style={styles.paso}>
                <View style={styles.pasoNum}><Text style={styles.pasoNumTexto}>{k + 1}</Text></View>
                <Text style={styles.pasoTexto} maxFontSizeMultiplier={1.2}>{p}</Text>
              </View>
            ))}
          </View>
        </LinearGradient>
      </View>
      <View style={styles.repisa}>
        {TIZAS.map((c, k) => <View key={c} style={[styles.tizaPieza, { left: 22 + k * 34, backgroundColor: c }]} />)}
      </View>
    </View>
  );
}

/** El mapa se oscurece de a poco; tocarlo cierra la pizarra. */
function Oscuro({ cerrar }: { cerrar: () => void }) {
  const o = useSharedValue(prefersReducedMotion() ? 1 : 0);
  useEffect(() => { o.value = withTiming(1, { duration: 260 }); }, [o]);
  const estilo = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[styles.oscuro, estilo]}>
      <Pressable style={styles.lleno} onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar la pizarra" />
    </Animated.View>
  );
}

/** Tu personaje flotando, con su sombra que se achica cuando sube. Habla mientras suena su voz. */
function Flota({ personaje, hablando }: { personaje?: Personaje | undefined; hablando: boolean }) {
  const t = useSharedValue(0);
  // Su lienzo 3D llega un ratito después: si abres y cierras enseguida, no se monta ni se desmonta nada.
  const [conCuerpo, setConCuerpo] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setConCuerpo(true), 320);
    return () => clearTimeout(id);
  }, []);
  const [gesto, setGesto] = useState<{ kind: 'talk' | 'wave'; key: number }>({ kind: 'wave', key: 1 });
  useEffect(() => {
    if (prefersReducedMotion()) return;
    t.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [t]);
  useEffect(() => {
    if (!hablando) return;
    setGesto((g) => ({ kind: 'talk', key: g.key + 1 }));
    const id = setInterval(() => setGesto((g) => ({ kind: 'talk', key: g.key + 1 })), 2000);
    return () => clearInterval(id);
  }, [hablando]);
  const subir = useAnimatedStyle(() => ({ transform: [{ translateY: -8 * t.value }] }));
  const sombraAnim = useAnimatedStyle(() => ({ opacity: 0.35 - 0.12 * t.value, transform: [{ scaleX: 1 - 0.18 * t.value }] }));
  return (
    <View style={styles.flota}>
      <Animated.View style={[styles.cuerpo, subir]}>{personaje && conCuerpo ? personaje({ alto: 232, gesto }) : null}</Animated.View>
      <Animated.View style={[styles.sombra, sombraAnim]} />
    </View>
  );
}

const styles = StyleSheet.create({
  todo: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 50, elevation: 50 },
  oscuro: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,14,32,0.62)' },
  lleno: { flex: 1 },
  cuerpo: { width: 148, height: 232 },
  columna: { flex: 1, paddingHorizontal: 18, justifyContent: 'space-between' },
  marco: {
    borderRadius: 18, borderWidth: 11, borderColor: LETRAS.marco, overflow: 'hidden',
    shadowColor: '#000000', shadowOpacity: 0.4, shadowRadius: 17, shadowOffset: { width: 0, height: 18 }, elevation: 12,
  },
  tabla: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 16, alignItems: 'center', minHeight: 236, borderWidth: 3, borderColor: LETRAS.canto },
  cab: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  cabTexto: { fontFamily: fuente.fuerte, fontSize: 15, color: 'rgba(247,243,230,0.85)' },
  tiza: { fontFamily: fuente.titulo, color: 'rgba(255,255,255,0.95)', textAlign: 'center', letterSpacing: 3, marginTop: 6, textShadowColor: 'rgba(255,255,255,0.6)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2 },
  palabras: { fontFamily: fuente.fuerte, fontSize: 21, lineHeight: 27, color: 'rgba(255,255,255,0.92)', textAlign: 'center', marginTop: 2 },
  pasos: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.55)', borderRadius: 999, paddingLeft: 4, paddingRight: 11, paddingVertical: 4 },
  pasoNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' },
  pasoNumTexto: { fontFamily: fuente.titulo, fontSize: 14, color: LETRAS.pizarra[2] },
  pasoTexto: { fontFamily: fuente.fuerte, fontSize: 15, color: 'rgba(255,255,255,0.94)' },
  repisa: { height: 14, marginHorizontal: 16, marginTop: -4, backgroundColor: LETRAS.canto, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, shadowColor: '#8A5E12', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  tizaPieza: { position: 'absolute', top: -5, height: 7, width: 26, borderRadius: 3 },
  medio: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 10 },
  globoCaja: { flex: 1, alignSelf: 'center', marginRight: 4 },
  globo: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingVertical: 13, paddingHorizontal: 15, ...sombra.tarjeta },
  globoTexto: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 24, color: color.tinta },
  cola: { position: 'absolute', right: -8, top: 26, width: 18, height: 18, backgroundColor: '#FFFFFF', borderRadius: 3, transform: [{ rotate: '45deg' }] },
  flota: { width: 148, height: 250, alignItems: 'center', justifyContent: 'flex-end' },
  sombra: { position: 'absolute', bottom: 0, width: 82, height: 14, borderRadius: 41, backgroundColor: '#000000' },
  botones: { flexDirection: 'row', gap: 12 },
});
