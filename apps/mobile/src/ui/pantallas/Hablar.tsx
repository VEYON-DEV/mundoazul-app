import type { AvatarConfig } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefersReducedMotion } from '../../lib/feedback';
import { AvatarHead } from '../AvatarHead';
import { aparecer, Boton, color, entrar, fuente, medida, sombra } from '../adn';

/*
 * Hablar: se abre sobre cualquier pantalla. Tu personaje en grande, lo que te dice en su globito,
 * las ondas mientras te escucha y lo que entendió, en grande. Abajo: mostrarle algo con la cámara,
 * escribir o terminar.
 */

export interface HablarVistaProps {
  avatar: AvatarConfig;
  fase: 'hidden' | 'listening' | 'writing' | 'thinking' | 'answer' | 'error';
  escuchando: boolean;
  preparando: boolean;
  transcripcion: string;
  respuesta: string;
  hablar: () => void;
  escribir: () => void;
  mostrarCamara?: () => void;
  terminar: () => void;
  escucharRespuesta?: () => void;
  abrirAjustes?: () => void;
}

function globoDe(p: HablarVistaProps): string {
  if (p.preparando) return 'Un momento, preparo el micrófono…';
  if (p.escuchando) return 'Te escucho.';
  if (p.fase === 'thinking') return 'Déjame pensar…';
  if (p.fase === 'writing') return 'Escríbeme lo que quieras.';
  if (p.respuesta) return p.respuesta;
  if (p.fase === 'error') return 'No te escuché bien. ¿Lo intentamos otra vez?';
  return '¿En qué te ayudo?';
}

export function HablarVista(p: HablarVistaProps) {
  const insets = useSafeAreaInsets();
  const texto = globoDe(p);
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={p.terminar}>
      <View style={styles.root}>
        <LinearGradient colors={['#3B74F5', '#1D4ED8', '#0C1E4A']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
        <View style={[styles.cuerpo, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
          <Animated.View key={texto} entering={aparecer(220)} style={styles.globo}>
            <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
              <Text style={styles.globoTexto} accessibilityLiveRegion="polite">
                {texto}
              </Text>
            </ScrollView>
            <View style={styles.cola} />
          </Animated.View>

          <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.cara}>
            <View style={styles.halo} />
            <AvatarHead config={p.avatar} size={180} text={p.respuesta || undefined} talking={p.fase === 'answer'} ring="transparent" />
          </Animated.View>

          <View style={styles.oido}>
            {p.escuchando ? <Ondas /> : null}
            {p.transcripcion ? (
              <Animated.Text entering={entrar(0)} style={styles.oidoTexto} numberOfLines={4}>
                «{p.transcripcion}»
              </Animated.Text>
            ) : null}
          </View>

          <View style={{ gap: 12 }}>
            {p.abrirAjustes ? <Boton texto="Permitir el micrófono" icono="ajustes" variante="claro" onPress={p.abrirAjustes} /> : null}
            {p.fase !== 'thinking' && p.fase !== 'writing' && !p.abrirAjustes ? (
              <Boton texto={p.escuchando ? 'Listo, ya te dije' : 'Hablar otra vez'} icono={p.escuchando ? 'check' : 'voz'} variante="claro" onPress={p.hablar} cargando={p.preparando} />
            ) : null}
            {p.escucharRespuesta ? <Boton texto="Escuchar otra vez" icono="escuchar" variante="vidrio" onPress={p.escucharRespuesta} /> : null}
            {p.mostrarCamara && p.fase !== 'thinking' && !p.escuchando ? (
              <Boton texto="Mostrar con la cámara" icono="camara" variante="vidrio" onPress={p.mostrarCamara} etiqueta="Abrir la cámara para mostrarle algo a tu personaje" />
            ) : null}
            <View style={styles.dos}>
              <Boton texto="Escribir" icono="lista" variante="vidrio" onPress={p.escribir} style={{ flex: 1 }} />
              <Boton texto="Ya está" icono="cerrar" variante="vidrio" onPress={p.terminar} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Onda({ i }: { i: number }) {
  const v = useSharedValue(0.3);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    v.value = withDelay(i * 110, withRepeat(withSequence(withTiming(1, { duration: 380, easing: Easing.inOut(Easing.quad) }), withTiming(0.3, { duration: 380, easing: Easing.inOut(Easing.quad) })), -1, false));
    return () => cancelAnimation(v);
  }, [i, v]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scaleY: v.value }] }));
  return <Animated.View style={[styles.onda, estilo]} />;
}

function Ondas() {
  return (
    <View style={styles.ondas} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <Onda key={i} i={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cuerpo: { flex: 1, paddingHorizontal: medida.margen, justifyContent: 'space-between' },
  globo: { backgroundColor: '#FFFFFF', borderRadius: 26, paddingVertical: 16, paddingHorizontal: 18, ...sombra.tarjeta },
  globoTexto: { fontFamily: fuente.fuerte, fontSize: 21, lineHeight: 28, color: color.tinta, textAlign: 'center' },
  cola: { position: 'absolute', bottom: -9, alignSelf: 'center', left: '50%', marginLeft: -10, width: 20, height: 20, borderRadius: 4, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  cara: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', width: 220, height: 220 },
  halo: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.14)' },
  oido: { alignItems: 'center', gap: 12, minHeight: 90, justifyContent: 'center' },
  oidoTexto: { fontFamily: fuente.titulo, fontSize: 24, lineHeight: 30, color: '#FFFFFF', textAlign: 'center' },
  ondas: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 48 },
  onda: { width: 8, height: 48, borderRadius: 4, backgroundColor: '#FFFFFF' },
  dos: { flexDirection: 'row', gap: 12 },
});
