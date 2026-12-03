import type { AvatarConfig } from '@mundoazul/shared';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type LayoutChangeEvent, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { colors, shadow, space, type } from '../../theme';
import { AvatarFace } from '../../ui/AvatarFace';
import { CardButton, CloseButton, WriteBox } from './assistant-controls';
import { useCardPlacement } from './assistant-layout';
import type { AssistantState } from './assistant-state';
import { useCompanionStage } from './companion-stage';
import { liveHeadSupported } from '../../features/companion3d/LiveHead';
import { useVoice } from './context';
import { CAMERA_ROUTE } from './navigation-destinations';
import { openAssistantCamera } from './navigation-runtime';
import { StatusBadge, type StatusKind } from './visuals';
import { VoiceButton } from './VoiceButton';

export { ASSISTANT_HIDDEN, type AssistantState } from './assistant-state';

/*
 * Cuando dices "Hey <tu nombre>" o tocas la cabeza de tu personaje (el control
 * para hablar), aparece un globo que sale de ella: te escucha, piensa y te
 * responde mientras habla. Nunca la tapa, así que se puede volver a mantenerla
 * presionada en todo momento, y normalmente ocupa a lo sumo un 30 %
 * del alto (ver assistant-placement): el juego se sigue viendo. Si la respuesta
 * no cabe, «Ver todo» la muestra entera y «Ver menos» la vuelve a achicar; el
 * texto también se desplaza dentro del globo. Siempre dice con palabras qué está
 * haciendo y tiene una ✕ a la vista. Un toque escucha y envía solo cuando la
 * persona calla: no hay «Listo». Si la pantalla no tiene esa cabeza, el
 * globo lleva la suya. Solo muestra: escuchar, responder, navegar, cerrarse sola
 * y el botón Atrás de Android son del proveedor de voz.
 */

type Phase = Exclude<AssistantState['phase'], 'hidden'>;

const FOCUS_MS = 300; // deja que el lector termine el cambio de pantalla antes de mover el foco
/** Expo web (la vista rápida en el navegador) no tiene eventos de foco del lector. */
const NATIVE = Platform.OS !== 'web';
const TAIL = 16;
const CARD_GAP = 8;
const FADE = ['rgba(255,255,255,0)', colors.paper] as const;

export function AssistantOverlay({
  state,
  avatar,
  onClose,
  onAsk,
}: {
  state: AssistantState;
  avatar: AvatarConfig;
  onClose: () => void;
  /** Lo que la persona escribió y decidió enviar. */
  onAsk: (text: string) => void;
}) {
  const voice = useVoice();
  const enCamara = usePathname() === CAMERA_ROUTE;
  const stage = useCompanionStage();
  const reader = voice.screenReaderEnabled;
  const still = voice.reduceMotion;
  const { phase, finished } = state;
  const [expanded, setExpanded] = useState(false);
  const place = useCardPlacement({ stageTop: stage?.top ?? null, expanded, phase });
  const message = useRef<ComponentRef<typeof Text>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const reading = useRef(false); // la persona movió el texto: ya no se sigue la última palabra
  const sizes = useRef({ box: 0, content: 0, offset: 0 });
  const [fit, setFit] = useState({ overflow: false, below: false });
  const [draft, setDraft] = useState('');
  // Alto de la cabecera y de los botones: con letra grande siempre caben enteros.
  const [frame, setFrame] = useState({ head: 0, foot: 0 });
  const keep = (part: 'head' | 'foot') => (e: LayoutChangeEvent) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    setFrame((f) => (f[part] === h ? f : { ...f, [part]: h }));
  };

  // Cada turno de escritura empieza con lo que se alcanzó a entender; mientras
  // la persona escribe, el borrador no se vuelve a tocar.
  const writingTurn = phase === 'writing' ? `${state.heard}\n${state.reply}` : null;
  const [turn, setTurn] = useState<string | null>(null);
  if (writingTurn !== turn) {
    setTurn(writingTurn);
    if (writingTurn !== null) setDraft(state.heard);
  }
  // Un turno nuevo (o cerrar) vuelve al globo chico; al cerrar se olvidan las medidas del texto.
  const [shown, setShown] = useState(phase);
  if (shown !== phase) {
    setShown(phase);
    if (phase === 'listening' || phase === 'hidden') setExpanded(false);
    if (phase === 'hidden') {
      sizes.current = { box: 0, content: 0, offset: 0 };
      setFit({ overflow: false, below: false });
    }
  }

  // Si se empezó a mantener presionado el micrófono del globo, sigue ahí hasta
  // soltarlo aunque la pantalla muestre el suyo: nunca se desmonta bajo el dedo.
  // Si el que se mantiene es el de la pantalla, el globo no pone otro encima.
  const own = useRef({ shown: false, held: false, pressed: false });
  const pressed = voice.micHeld && (own.current.pressed || (own.current.shown && !own.current.held));
  const ownMic = pressed || (place.ownMic && !voice.micHeld);
  own.current = { shown: phase !== 'hidden' && ownMic, held: voice.micHeld, pressed };

  const pending = phase === 'listening' || phase === 'thinking';
  const dismiss = pending ? voice.cancelListening : onClose;

  useEffect(() => {
    reading.current = false;
  }, [phase]);

  // Con lector, el foco va al mensaje principal una vez por fase: la respuesta se
  // lee entera una sola vez y lo que se va escuchando no interrumpe. Mientras
  // escucha no se mueve: el lector hablaría sobre el micrófono abierto, y el foco
  // sigue en el botón del micrófono, que ahora dice «Enviar ya».
  useEffect(() => {
    if (!reader || !NATIVE || phase === 'hidden' || phase === 'listening') return;
    const t = setTimeout(() => {
      if (message.current) AccessibilityInfo.sendAccessibilityEvent(message.current, 'focus');
    }, FOCUS_MS);
    return () => clearTimeout(t);
  }, [reader, phase]);

  if (phase === 'hidden') return null;

  const status = statusOf(phase, voice.speaking, voice.preparing, finished);
  // La cabeza viva que se toca para hablar ya está al lado (o en el pie del globo): no se repite otra cara.
  const liveFace = liveHeadSupported && voice.avatar !== null;
  const heard = state.heard ? `“${state.heard}”` : '';
  // Con un toque basta hablar: al callar se envía solo. Antes de oírte lo dice una vez; mantener presionado tiene su aviso.
  const cue = phase !== 'listening' ? '' : voice.preparing ? 'Espera un momento…' : voice.micHeld ? 'Suelta para enviar.' : state.heard ? '' : 'Cuando termines, te respondo.';
  const main =
    phase === 'listening' ? heard : phase === 'thinking' ? heard : phase === 'writing' ? state.reply || '¿Qué necesitas? Escríbelo aquí.' : state.reply;
  const quote = phase === 'answer' || phase === 'error' ? heard : '';
  const quiet = phase === 'thinking';
  const growing = phase === 'listening' || (phase === 'answer' && !finished);
  const hasText = Boolean(main || quote || cue);
  const send = () => {
    const ask = draft.trim();
    if (ask) onAsk(ask);
  };
  // ¿El texto no cabe en el globo, y queda algo más abajo de lo que se ve?
  const measure = (next: Partial<typeof sizes.current>) => {
    const m = (sizes.current = { ...sizes.current, ...next });
    const overflow = m.content > m.box + 2;
    const below = overflow && m.content - m.offset - m.box > 4;
    setFit((f) => (f.overflow === overflow && f.below === below ? f : { overflow, below }));
  };

  // Para volver a hablar está el micrófono de siempre (el de la pantalla o el del
  // globo): aquí no se repite.
  const actions: ReactNode[] = [];
  if (phase === 'answer' && finished && voice.enabled && state.reply)
    actions.push(
      <CardButton key="hear" kind="soft" label="Escuchar" hint="Tu personaje lo dice otra vez" icon="escuchar" still={still} onPress={() => voice.speak(state.reply, { explicit: true })} />,
    );
  // Después de responder, mostrarle algo con la cámara: solo si el servidor puede recibir la foto,
  // y no en la cámara misma (aunque todavía no esté lista o falte el permiso).
  if (phase === 'answer' && finished && voice.camaraDisponible && !enCamara)
    actions.push(
      <CardButton key="camera" kind="quiet" label="Mostrar con la cámara" hint="Abre la cámara para que tu personaje vea lo que le muestras" icon="camara" still={still} onPress={() => { onClose(); openAssistantCamera(); }} />,
    );
  if (phase === 'error') {
    if (voice.micPermission === 'denied')
      actions.push(<CardButton key="settings" label="Abrir ajustes" hint="Permite el micrófono en los ajustes del celular" still={still} onPress={() => void Linking.openSettings()} />);
    actions.push(<CardButton key="write" kind="quiet" label="Escribir" hint="Escríbele sin usar el micrófono" still={still} onPress={voice.write} />);
  }
  if (expanded || (hasText && fit.overflow))
    actions.push(
      <CardButton
        key="more"
        kind="quiet"
        label={expanded ? 'Ver menos' : 'Ver todo'}
        hint={expanded ? 'Achica el globo para ver el juego' : 'Agranda el globo para leer todo'}
        still={still}
        onPress={() => setExpanded((e) => !e)}
      />,
    );

  const edge = place.edge === 'top' ? { top: place.offset } : { bottom: place.offset };
  const portrait = place.compact ? 44 : 52;
  // El tope de alto nunca corta la cabecera ni los botones: lo que se achica es el texto (con «Ver todo»).
  const whole = space.sm * 2 + frame.head + (frame.foot ? CARD_GAP + frame.foot : 0) + (hasText ? CARD_GAP : 0);

  return (
    <View ref={place.area} onLayout={place.onAreaLayout} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        entering={still ? undefined : FadeIn.duration(160)}
        exiting={still ? undefined : FadeOut.duration(120)}
        style={[styles.card, shadow.card, edge, { maxHeight: Math.max(place.maxHeight, whole) }]}
      >
        {place.tail !== null ? (
          <View pointerEvents="none" style={[styles.tail, place.edge === 'top' ? styles.tailUp : styles.tailDown, { left: place.tail - TAIL / 2 }]} />
        ) : null}
        <View style={styles.head} onLayout={keep('head')}>
          {stage || liveFace ? null : (
            <View style={[styles.portrait, { width: portrait, height: portrait, borderRadius: portrait / 2 }]}>
              <AvatarFace config={avatar} size={portrait} />
            </View>
          )}
          <View style={styles.status}>
            <StatusBadge kind={status.kind} label={status.label} still={still} />
          </View>
          {/* Mientras se mantiene presionado, cancelar es deslizar (su ✕ va junto a la cabeza): aquí no se repite. */}
          {voice.micHeld ? null : (
            <View style={styles.close}>
              <CloseButton label={pending ? 'Cancelar' : 'Cerrar'} hint={pending ? 'Descarta lo que dijiste y cierra' : undefined} still={still} onPress={dismiss} />
            </View>
          )}
        </View>

        {hasText ? (
          <View style={styles.textBox}>
            <ScrollView
              ref={scroll}
              style={styles.scroll}
              contentContainerStyle={styles.texts}
              keyboardShouldPersistTaps="handled"
              onLayout={(e) => measure({ box: e.nativeEvent.layout.height })}
              onScroll={(e) => measure({ offset: e.nativeEvent.contentOffset.y })}
              scrollEventThrottle={100}
              onScrollBeginDrag={() => (reading.current = true)}
              onContentSizeChange={(_, h) => {
                measure({ content: h });
                // Lo que se escucha y la respuesta crecen hacia abajo: se sigue la última palabra.
                if (growing && !reading.current) scroll.current?.scrollToEnd({ animated: !still });
              }}
            >
              {quote ? (
                <Text style={styles.quote} numberOfLines={expanded ? undefined : 1} accessibilityLabel={`Dijiste: ${state.heard}`}>
                  {quote}
                </Text>
              ) : null}
              {main ? (
                <Text
                  ref={message}
                  style={quiet ? styles.quiet : phase === 'listening' ? styles.heard : styles.reply}
                  accessibilityLabel={phase === 'listening' && state.heard ? `Voy entendiendo: ${state.heard}` : undefined}
                >
                  {main}
                </Text>
              ) : null}
              {cue ? <Text style={styles.quiet}>{cue}</Text> : null}
            </ScrollView>
            {/* Lo que sigue más abajo se desvanece en vez de cortarse a media línea. */}
            {fit.below ? <LinearGradient pointerEvents="none" colors={FADE} style={styles.fade} /> : null}
          </View>
        ) : null}

        {phase === 'writing' ? <WriteBox value={draft} onChange={setDraft} onSend={send} still={still} /> : null}
        {actions.length > 0 || ownMic ? (
          <View style={styles.foot} onLayout={keep('foot')}>
            <View style={styles.actions}>{actions}</View>
            {ownMic ? <VoiceButton floating={false} size={56} anchor={false} /> : null}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

function statusOf(phase: Phase, speaking: boolean, preparing: boolean, finished: boolean): { kind: StatusKind; label: string } {
  switch (phase) {
    case 'listening':
      return preparing ? { kind: 'thinking', label: 'Preparando micrófono' } : { kind: 'listening', label: 'Te escucho' };
    case 'thinking':
      return { kind: 'thinking', label: 'Pensando' };
    case 'answer':
      return speaking ? { kind: 'speaking', label: 'Hablando' } : finished ? { kind: 'idle', label: 'Tu turno' } : { kind: 'idle', label: 'Te respondo' };
    case 'writing':
      return { kind: 'idle', label: 'Escríbeme' };
    case 'error':
      return { kind: 'error', label: 'Hubo un problema' };
  }
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: space.sm, right: space.sm, gap: CARD_GAP, padding: 14, borderRadius: 30, backgroundColor: colors.paper, borderBottomWidth: 6, borderBottomColor: 'rgba(14,27,61,0.1)' },
  tail: { position: 'absolute', width: TAIL, height: TAIL, backgroundColor: colors.paper, transform: [{ rotate: '45deg' }] },
  tailUp: { top: -TAIL / 2 + 1 },
  tailDown: { bottom: -TAIL / 2 + 1 },
  // Si el estado y la ✕ no caben en una fila (letra grande), la ✕ baja, a la derecha.
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  portrait: { overflow: 'hidden', backgroundColor: colors.azulSuave },
  status: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  close: { marginLeft: 'auto' },
  textBox: { flexShrink: 1, minHeight: 0 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 26 },
  texts: { gap: 4, paddingHorizontal: 4, paddingBottom: 2 },
  quote: { ...type.bodyMuted, fontSize: 18, lineHeight: 24, fontStyle: 'italic' },
  heard: { ...type.body, fontSize: 20, lineHeight: 28 },
  reply: type.body,
  quiet: { ...type.bodyMuted, fontStyle: 'italic' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
