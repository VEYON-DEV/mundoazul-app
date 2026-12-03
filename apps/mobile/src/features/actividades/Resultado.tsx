import { type Activity, type CompleteResponse, ISLANDS, SPHERE_NAME, type SphereState } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMe } from '../../api/queries';
import { success } from '../../lib/feedback';
import { Celebration } from '../../ui/Celebration';
import { Boton, color, Confeti, Enlace, entrar, fuente, medida, resorte, sombra, tonos } from '../../ui/adn';
import { Icon, type IconName } from '../../ui/icons';
import { SphereRing } from '../../ui/SphereRing';
import { AvatarPreview } from '../../world/AvatarPreview';
import { mensajeDeBono } from './resultado-texto';

/** Alto desde el que caben tu personaje, el título, la tarjeta y los botones. */
const HERO_BODY = 520;

const GROWN: Partial<Record<SphereState, string>> = {
  activa: '¡Tu esfera despertó!',
  fortalecida: '¡Tu esfera está fortalecida!',
  avanzada: '¡Tu esfera llegó a avanzada!',
  maestra: '¡Esfera maestra! Lo lograste.',
};
/** Lo mismo, escrito en una línea corta en la tarjeta. */
const GROWN_CORTO: Partial<Record<SphereState, string>> = {
  activa: '¡Tu esfera despertó!',
  fortalecida: '¡Esfera fortalecida!',
  avanzada: '¡Esfera avanzada!',
  maestra: '¡Esfera maestra!',
};

/**
 * Celebración al terminar (ADN): fondo verde de fiesta con confeti, tu personaje festeja, la
 * energía ganada sube en una píldora dorada y la esfera crece en una tarjeta blanca. Abajo, la
 * salida principal es una píldora blanca grande; la segunda va como enlace blanco subrayado y dice
 * adónde lleva: repetir aquí mismo o, en una práctica de tu plan, volver al cuaderno
 * (`againLabel`/`againIcon`/`againHint`). `doneLabel` nombra la salida principal.
 */
export function Resultado({
  activity,
  result,
  say,
  onAgain,
  onDone,
  againLabel = 'Hacerlo otra vez',
  againIcon,
  againHint,
  doneLabel = 'Volver a mi mundo',
  doneIcon = 'mundo',
}: {
  activity: Activity;
  result: CompleteResponse;
  say: (text: string) => void;
  /** Sin ella (una práctica del plan) queda una sola salida. */
  onAgain?: () => void;
  onDone: () => void;
  againLabel?: string;
  againIcon?: IconName;
  againHint?: string;
  doneLabel?: string;
  doneIcon?: IconName;
}) {
  const me = useMe();
  const isla = ISLANDS.find((i) => i.id === result.island);
  const tinte = isla?.color ?? color.marca;
  const grew = result.after.state !== result.before.state ? GROWN[result.after.state] : undefined;
  const crecio = result.after.state !== result.before.state ? GROWN_CORTO[result.after.state] : undefined;
  const energy = useCountUp(result.energy);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [body, setBody] = useState(0);
  // En un celular chico o con letra grande, tu personaje festejando cede su lugar a la tarjeta y los botones.
  const withHero = body >= HERO_BODY;
  const heroHeight = Math.round(Math.min(230, Math.max(150, height * 0.26)));
  const nombre = comoTeLlamo(me.data?.profile);

  useEffect(() => {
    success();
    const parts = result.counted
      ? [`¡Muy bien! Ganaste ${result.energy} de Energía Azul.`, grew ?? `Tu ${SPHERE_NAME[result.island]} está al ${result.after.percent} por ciento.`]
      : ['¡Buena práctica! Hoy ya sumaste la energía de esta actividad, pero practicar siempre ayuda.'];
    const bonus = mensajeDeBono(result);
    if (bonus) parts.push(bonus);
    say(parts.join(' '));
  }, [result, grew, say]);

  const titulo = result.counted ? '¡Muy bien' : '¡Buena práctica';
  return (
    <View style={styles.root} onLayout={(e) => setBody(e.nativeEvent.layout.height)}>
      <LinearGradient colors={tonos.fiesta.colores} style={StyleSheet.absoluteFill} />
      <Confeti />
      <Celebration burst={1} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }]} showsVerticalScrollIndicator={false}>
        <Animated.Text entering={ZoomIn.springify().damping(resorte.alegre.damping).stiffness(resorte.alegre.stiffness)} style={styles.title} accessibilityRole="header">
          {nombre ? `${titulo},\n${nombre}!` : `${titulo}!`}
        </Animated.Text>

        {withHero && me.data?.avatar ? (
          <View style={[styles.hero, { height: heroHeight }]}>
            <View style={styles.halo} />
            {/* Sin ancho propio el lienzo mediría 0: ocupa todo el ancho del héroe. */}
            <View style={styles.heroLienzo}>
              <AvatarPreview config={me.data.avatar} height={heroHeight} bare gesture={{ kind: 'cheer', key: 1 }} />
            </View>
          </View>
        ) : null}

        {result.counted ? (
          <Animated.View entering={entrar(3)} style={styles.ganaste} accessible accessibilityLabel={`Más ${result.energy} de Energía Azul`}>
            <Icon name="energia" size={34} />
            <Text style={styles.ganasteTexto} numberOfLines={1} adjustsFontSizeToFit>
              +{energy} Energía Azul
            </Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={entrar(4)} style={styles.card}>
          <SphereRing island={result.island} color={tinte} percent={result.after.percent} from={result.before.percent} size={84} />
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>{activity.title}: listo</Text>
            <Text style={[styles.cardSub, crecio ? { color: tinte } : null]}>
              {result.counted ? (crecio ?? `Tu esfera está al ${result.after.percent} %.`) : 'Hoy ya sumaste su energía.'}
            </Text>
          </View>
        </Animated.View>

        {result.bonusReason ? (
          <Animated.View entering={entrar(5)} style={styles.bonus}>
            <Icon name="check" size={26} color={color.okTexto} />
            <Text style={styles.bonusText}>
              {result.bonusReason} +{result.bonusCredits} de Energía Azul
            </Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={entrar(6)} style={styles.actions}>
          <Boton texto={doneLabel} icono={doneIcon} variante="claro" onPress={onDone} />
          {onAgain ? (
            <Enlace texto={againLabel} claro onPress={onAgain} etiqueta={againHint ? `${againLabel}. ${againHint}` : undefined}>
              {againIcon ? <Icon name={againIcon} size={22} color="#FFFFFF" /> : null}
            </Enlace>
          ) : null}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/** Cómo te saluda: tu apodo o, si no hay, tu primer nombre. */
function comoTeLlamo(profile: { name: string; nickname: string | null } | null | undefined): string {
  if (!profile) return '';
  const apodo = profile.nickname?.trim();
  if (apodo) return apodo;
  return profile.name.trim().split(/\s+/)[0] ?? '';
}

/** Número que sube de 0 al valor en menos de un segundo. */
function useCountUp(target: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (target <= 0) return;
    const started = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - started) / 800);
      setN(Math.round(target * k));
      if (k >= 1) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [target]);
  return n;
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  // Si no cabe todo, se desliza; si cabe, los botones quedan abajo.
  scroll: { flexGrow: 1, gap: 14, paddingHorizontal: medida.margen },
  title: { fontFamily: fuente.titulo, fontSize: 40, lineHeight: 44, color: '#FFFFFF', textAlign: 'center', letterSpacing: -0.6 },
  hero: { alignItems: 'center', justifyContent: 'flex-end' },
  heroLienzo: { alignSelf: 'stretch' },
  halo: { position: 'absolute', bottom: 0, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.16)' },
  ganaste: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 58,
    paddingHorizontal: 22,
    borderRadius: medida.pildora,
    backgroundColor: color.sol,
    borderBottomWidth: 5,
    borderBottomColor: color.solBorde,
    ...sombra.tarjeta,
  },
  ganasteTexto: { fontFamily: fuente.titulo, fontSize: 24, color: color.tinta },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 14, ...sombra.tarjeta },
  cardText: { flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: fuente.titulo, fontSize: 20, lineHeight: 24, color: color.tinta },
  cardSub: { fontFamily: fuente.fuerte, fontSize: 17, lineHeight: 22, color: color.tinta2, marginTop: 2 },
  bonus: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.okSuave, borderRadius: medida.radioFila, padding: 14 },
  bonusText: { flex: 1, fontFamily: fuente.titulo, fontSize: 18, color: color.okTexto },
  actions: { marginTop: 'auto', gap: 6, paddingTop: 8 },
});
