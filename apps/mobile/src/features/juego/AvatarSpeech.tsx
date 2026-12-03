import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  type AnimatedRef,
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  measure,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useVoice } from '../../lib/voice/context';
import { color, fuente, sombra } from '../../ui/adn';
import type { AvatarBox } from './avatar-screen';
import { TalkToMe } from './spatial-hud';
import { bubbleLift, bubbleTailX, bubbleTimeLeft } from './speech-bubble';

/*
 * Tu personaje abajo a la izquierda (su cabeza viva con «Hablar») y lo que te
 * dice en el globo blanco del ADN junto a su cabeza, con la colita hacia ella y
 * sin tapar la tarjeta de abajo. Si ahí
 * taparía a tu personaje en la escena (celular chico, letra grande), sube y
 * queda encima de él, con la colita hacia él. Cada línea nueva lo muestra y se
 * va sola unos segundos después de decirla (o de que hubo tiempo de leerla, con
 * la voz apagada; ver speech-bubble). Tocarlo lo cierra. Con lector de pantalla
 * no se va solo y el lector lo anuncia al salir. Mientras conversan, lo que
 * dice está en la tarjeta del asistente: este globo se guarda.
 */

const TAIL = 18;
/** Radio del globo (el mismo del Globo del ADN). */
const RADIO = 24;
/** Lo que tarda en desvanecerse el globo. */
const EXIT_MS = 260;
/** Lo que sube el globo hasta que su colita pasa de la derecha a abajo. */
const TAIL_SWAP = 24;
/** Lo que puede quedar de más sobre tu personaje antes de que el globo baje a acercarse. */
const DRIFT = 40;

interface Line {
  text: string;
  /** Cuenta las líneas: la misma frase dicha otra vez es una línea nueva. */
  id: number;
  at: number;
  hidden: boolean;
}

/** El globo de la línea de ahora: si se ve y cómo cerrarlo. */
function useBubble(text: string, speaking: boolean, screenReader: boolean) {
  const [line, setLine] = useState<Line>(() => ({ text, id: 0, at: Date.now(), hidden: false }));
  let now = line;
  if (text !== line.text) {
    now = { text, id: line.id + 1, at: Date.now(), hidden: false };
    setLine(now);
  }
  // Cuándo terminó de hablar con esta línea a la vista. En una ref y en el mismo efecto que el
  // reloj: con un estado aparte, el reloj se armaba un instante con el dato viejo y lo cerraba antes.
  const wasSpeaking = useRef(speaking);
  const spoke = useRef<{ id: number; at: number } | null>(null);
  useEffect(() => {
    if (wasSpeaking.current && !speaking) spoke.current = { id: now.id, at: Date.now() };
    wasSpeaking.current = speaking;
    if (now.hidden || !now.text) return;
    const spokeAt = spoke.current?.id === now.id ? spoke.current.at : null;
    const left = bubbleTimeLeft({ text: now.text, shownAt: now.at, now: Date.now(), speaking, spokeAt, screenReader });
    if (left === null) return;
    const id = now.id;
    const timer = setTimeout(() => setLine((l) => (l.id === id ? { ...l, hidden: true } : l)), left);
    return () => clearTimeout(timer);
  }, [now, speaking, screenReader]);
  const dismiss = () => setLine((l) => ({ ...l, hidden: true }));
  return { id: now.id, shown: !now.hidden && Boolean(now.text), dismiss };
}

/** Lo que hay que mirar para no tapar a tu personaje: dónde está en la escena y el borde de la cabecera. */
interface Avoid {
  avatar: SharedValue<AvatarBox>;
  ceiling: number;
}

const NOWHERE: AvatarBox = [];

/**
 * Cuánto sube el globo para no tapar a tu personaje y dónde va su colita. Sube
 * con un margen abajo (no con un desplazamiento): así sigue dentro de la barra
 * de abajo y se puede tocar también en Android. Su lugar propio es lo que se
 * mide más lo que ya subió.
 */
function useLift(spot: AnimatedRef<View>, avoid: Avoid | undefined, shown: boolean, reduceMotion: boolean) {
  const relayout = useSharedValue(0);
  // Al irse, el globo se desvanece donde estaba y recién después su lugar vuelve abajo.
  const showing = useSharedValue(shown);
  useEffect(() => {
    showing.value = shown;
  }, [shown, showing]);
  const ceiling = useSharedValue(avoid?.ceiling ?? 0);
  useEffect(() => {
    ceiling.value = avoid?.ceiling ?? 0;
  }, [avoid?.ceiling, ceiling]);
  const goal = useSharedValue(0);
  const lift = useSharedValue(0);
  const lifted = useSharedValue(false);
  const tailX = useSharedValue(0);
  const avatar = avoid?.avatar;
  useAnimatedReaction(
    () => {
      // Hasta que se acomoda la primera vez no hay nada que medir.
      if (relayout.value === 0) return null;
      if (!showing.value) return { dy: 0, tail: tailX.value, gone: true };
      const at = avatar ? avatar.value : NOWHERE;
      const m = measure(spot);
      if (!m) return null;
      const up = lift.value;
      const s = [m.pageX, m.pageY + up, m.pageX + m.width, m.pageY + m.height + up];
      const dy = bubbleLift(s, at, ceiling.value, lifted.value);
      return { dy, tail: dy < 0 ? bubbleTailX(s, at, TAIL, RADIO) : tailX.value, gone: false };
    },
    (next) => {
      if (!next) return;
      if (next.gone) {
        if (goal.value === 0) return;
        goal.value = 0;
        lifted.value = false;
        lift.value = withDelay(EXIT_MS + 80, withTiming(0, { duration: 0 }));
        return;
      }
      lifted.value = next.dy < 0;
      tailX.value = next.tail;
      // Quieto mientras se lee: ya subido, sube más si tu personaje lo alcanza y baja solo si quedó
      // muy alto (al terminar de llegar la cámara) o si su lugar queda libre. No sigue cada paso
      // de tu personaje, así se lee y se toca sin que se mueva.
      const higher = next.dy < goal.value - 4;
      const lower = goal.value < 0 && (next.dy === 0 || next.dy > goal.value + DRIFT);
      if (!higher && !lower) return;
      goal.value = next.dy;
      lift.value = reduceMotion ? -next.dy : withTiming(-next.dy, { duration: 240 });
    },
  );
  const spotStyle = useAnimatedStyle(() => ({ marginBottom: lift.value }));
  // La colita sigue al globo mientras sube o baja: a la derecha en su lugar, abajo ya subido.
  const sideTail = useAnimatedStyle(() => ({ opacity: interpolate(lift.value, [0, TAIL_SWAP], [1, 0], Extrapolation.CLAMP) }));
  const downTail = useAnimatedStyle(() => ({ opacity: interpolate(lift.value, [0, TAIL_SWAP], [0, 1], Extrapolation.CLAMP), left: tailX.value }));
  const onLayout = () => {
    relayout.value += 1;
  };
  return { spotStyle, sideTail, downTail, onLayout };
}

export function CompanionSpeech({ text, avoid }: { text: string; avoid?: Avoid }) {
  const { interacting, reduceMotion, speaking, screenReaderEnabled } = useVoice();
  const bubble = useBubble(text, speaking, screenReaderEnabled);
  const spot = useAnimatedRef<View>();
  const shown = !interacting && bubble.shown;
  const place = useLift(spot, avoid, shown, reduceMotion);
  return (
    <View style={styles.row} pointerEvents="box-none">
      <TalkToMe />
      <View style={styles.side} pointerEvents="box-none">
        {/* Siempre montado: el lector anuncia cada globo que sale aquí. */}
        <Animated.View ref={spot} style={[styles.live, place.spotStyle]} accessibilityLiveRegion="polite" pointerEvents="box-none" onLayout={place.onLayout}>
          {!shown ? null : (
            <Animated.View
              entering={reduceMotion ? undefined : FadeIn.duration(220)}
              exiting={reduceMotion ? undefined : FadeOut.duration(EXIT_MS)}
              style={styles.bubble}
            >
              {/* Una línea nueva con el globo ya a la vista cambia adentro: no deja un globo viejo desvaneciéndose. */}
              <Animated.View key={bubble.id} entering={reduceMotion ? undefined : FadeIn.duration(220)}>
                <Pressable accessibilityRole="button" accessibilityLabel={text} accessibilityHint="Toca para cerrarlo" onPress={bubble.dismiss} style={styles.press}>
                  <Text style={styles.text}>{text}</Text>
                </Pressable>
              </Animated.View>
              {/* La colita: a la izquierda, hacia la cabeza de tu personaje; abajo, hacia él en la escena si el globo subió. */}
              <Animated.View pointerEvents="none" style={[styles.tail, place.sideTail]} />
              <Animated.View pointerEvents="none" style={[styles.tailDown, place.downTail]} />
            </Animated.View>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  // A la derecha de la cabeza: el globo pegado a ella, con su colita hacia su cara.
  side: { flex: 1, minWidth: 0, paddingBottom: 18 },
  // Del ancho del globo y pegado a la izquierda: lo que se mide es el globo mismo.
  live: { alignSelf: 'flex-start', maxWidth: '100%' },
  bubble: { maxWidth: 340, borderRadius: RADIO, backgroundColor: '#FFFFFF', ...sombra.tarjeta },
  press: { paddingHorizontal: 16, paddingVertical: 12 },
  // Un cuadrado girado de puntas redondas que asoma por el costado izquierdo del globo, hacia la cabeza.
  tail: { position: 'absolute', left: -TAIL / 2 + 2, bottom: 14, width: TAIL, height: TAIL, borderRadius: 4, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  tailDown: { position: 'absolute', bottom: -TAIL / 2 + 2, left: 0, width: TAIL, height: TAIL, borderRadius: 4, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  text: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: color.tinta },
});
