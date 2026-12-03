import { ISLANDS } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { smartCameraAvailable } from '../../../../modules/smart-camera';
import { type ReactNode, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCompanionOnStage } from '../../../lib/voice/companion-stage';
import { colors, shadow, space } from '../../../theme';
import { Boton, color, fuente, medida, PieAcciones, sombra } from '../../../ui/adn';
import { Celebration } from '../../../ui/Celebration';
import { ActivityHeader } from '../ActivityHeader';
import type { ActivityProps } from '../types';
import { ExerciseStage, type StagePoint } from './ExerciseStage';
import { PausaGrande } from './movement-kit';
import { usePassport } from './passport';
import { PlacementGuide } from './phone-placement';
import { PoseDuet } from './PoseDuet';
import { lineRoom, SpatialLine } from './SpatialLine';
import { passportFor } from './sppb';
import { MAX_TRIES, timesOf } from './therapy-flow';
import {
  BalancePanel,
  CameraPanel,
  ChairOncePanel,
  ChairPanel,
  CompanionButton,
  CompanionCard,
  DockScroll,
  LetterPicker,
  PausePanel,
  POSE_NAME,
  RevealPanel,
  RiskPanel,
  type StartCamera,
  StartPanel,
  WalkPanel,
} from './therapy-panels';
import { stageOf, type Therapy, useTherapy } from './use-therapy';

/*
 * Mi prueba física (Valle del Movimiento): la prueba corta que usa Vivifrail para
 * orientar la letra de la rueda (SPPB: equilibrio, 4 metros y la silla), con
 * la misma pantalla de la Rutina. Tu personaje, a pantalla completa, hace cada
 * prueba y la dice desde un globo corto sobre su cabeza. Arriba, la cápsula
 * con Salir y el micrófono; durante la prueba muestra en cuál de las tres vas
 * y, al tocarla, «Pausa». Abajo, una placa corta y lo que marca quien acompaña,
 * aparte en su tarjeta azul; la «Pausa» enorme queda solo cuando es lo único
 * que hay que tocar. Con cámara (si la eliges), tu lado del dúo va a la
 * derecha y mide el equilibrio y la silla; los 4 metros los cronometra quien
 * acompaña. Cada resultado dice si lo midió la cámara o se marcó a mano.
 * La letra se guarda solo en este celular, si la confirmas; a la API va solo
 * que se hizo la prueba. Solo orienta: la confirma quien te atiende.
 * El estado vive en useTherapy; aquí solo se compone la pantalla.
 */

const VALLE = ISLANDS.find((i) => i.id === 'movimiento')!.color;
/** Lo de abajo no pasa de esta parte de la pantalla: arriba siempre se ve tu personaje. */
const SHEET_SHARE = 0.56;
/** Cómo empezar, las preguntas y la letra son lo importante de ese momento: pueden subir un poco más. */
const SHEET_SHARE_END = 0.66;
const HAZE_TOP = ['rgba(255,255,255,0.96)', 'rgba(255,255,255,0.82)', 'rgba(255,255,255,0)'] as const;
const HAZE_BOTTOM = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.85)'] as const;
const HAZE_FADE = 36;
/** El globo nunca le quita a tu personaje más que esta parte de la franja libre. */
const LINE_SHARE = 0.4;
/** Las tres pruebas: equilibrio, 4 metros y la silla. */
const PRUEBAS = 3;

export default function Terapia({ activity, onExit, onComplete, say }: ActivityProps) {
  const r = useTherapy({ onComplete, say });
  const saved = usePassport();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const [topH, setTopH] = useState(0);
  const [sheetH, setSheetH] = useState(0);
  const [lineH, setLineH] = useState(0);
  const anchor = useSharedValue<StagePoint>({ x: width / 2, y: height * 0.3 });
  const withCamera = r.cameraChoice;
  const camera: StartCamera = { available: smartCameraAvailable, on: smartCameraAvailable && withCamera, set: r.setCameraChoice };
  const { s, flow } = r;
  const duet = r.watching;
  const col = duet ? duetColumn(width, height - topH - sheetH) : null;
  const spoken = duet ? null : bubbleFor(r, saved !== null);
  const room = spoken ? Math.min(lineRoom(lineH, fontScale), (height - topH - sheetH) * LINE_SHARE) : 0;
  const band = { top: topH + room, bottom: sheetH, right: col ? col.w + space.sm * 2 : 0 };
  // La tarjeta del asistente se pone debajo de Salir y del micrófono, sin otro retrato.
  useCompanionOnStage(r.focused && topH ? { top: topH } : null);
  // Durante las pruebas, la cápsula dice en cuál vas; al tocarla, «Pausa» (no en las preguntas ni en pausa).
  const testing = !r.setup && s.kind !== 'inicio' && s.kind !== 'letra';
  const vivo = testing ? { hecho: Math.min(stageOf(flow) + 1, PRUEBAS), total: PRUEBAS } : null;
  const pausable = testing && !r.paused && s.kind !== 'riesgo';
  const reveal = !r.setup && s.kind === 'letra';
  const tall = r.setup === 'inicio' || s.kind === 'riesgo' || reveal;

  return (
    <View style={styles.root}>
      <ExerciseStage
        config={r.avatar}
        activity={r.move}
        scene={r.scene}
        view={r.view}
        exerciseKey={`${s.kind}-${s.kind === 'equilibrio' ? s.pose : ''}-${r.setup ?? ''}-${r.mode}-${r.setup === 'encuadre' ? r.stand : ''}`}
        onRep={r.onAvatarRep}
        stand={r.stand}
        label={stageLabel(r)}
        band={band}
        anchor={anchor}
      />

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none" onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
        <LinearGradient pointerEvents="none" colors={HAZE_TOP} locations={[0, 0.6, 1]} style={[StyleSheet.absoluteFill, { bottom: -HAZE_FADE }]} />
        <ActivityHeader activity={activity} onExit={onExit} floating vivo={vivo} {...(pausable ? { onPausa: r.pause } : {})} />
        {r.note ? (
          <Text style={styles.note} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3}>
            {r.note}
          </Text>
        ) : null}
      </View>

      {spoken && topH ? <SpatialLine text={spoken} anchor={anchor} top={topH} right={band.right} width={width} onHeight={setLineH} /> : null}

      {col && topH ? (
        <View style={[styles.duet, shadow.card, { top: topH + col.top, width: col.w, height: col.h }]}>
          <PoseDuet
            exercise={r.pose ? 'sppbSideBySide' : 'sitToStand'}
            needs={r.needs}
            counting={false}
            active={false}
            exerciseKey={`${s.kind}-${s.kind === 'equilibrio' ? s.pose : ''}`}
            onRep={noop}
            onSeen={r.onSeen}
            onUnavailable={r.cameraLost}
            onFrame={r.onFrame}
            color={VALLE}
          />
        </View>
      ) : null}

      <View style={[styles.dock, { maxHeight: height * (tall ? SHEET_SHARE_END : SHEET_SHARE), paddingBottom: insets.bottom + space.sm }]} onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}>
        <LinearGradient pointerEvents="none" colors={HAZE_BOTTOM} style={[StyleSheet.absoluteFill, { top: -HAZE_FADE }]} />
        <DockScroll>{panelFor(r, say, camera)}</DockScroll>
        <Animated.View key={`${s.kind}-${r.setup}-${r.mode}-${r.paused}-${r.slow}-${r.byHand}`} entering={FadeIn.duration(200)} style={styles.actions}>
          {actionsFor(r, camera.on)}
        </Animated.View>
      </View>
      {reveal ? <Celebration burst={flow.demo ? 0 : 1} /> : null}
    </View>
  );
}

const noop = () => undefined;

/** Lo que va en la placa de abajo: una por momento. */
function panelFor(r: Therapy, say: ActivityProps['say'], camera: StartCamera): ReactNode {
  const { s } = r;
  if (r.paused) return <PausePanel />;
  if (r.setup === 'inicio') return <StartPanel onLetter={r.openLetters} onExample={r.example} camera={camera} />;
  if (r.setup === 'letras') return <LetterPicker onPick={r.pickLetter} />;
  if (r.setup === 'camara') return <CameraPanel />;
  if (r.setup === 'encuadre') return <PlacementGuide stand={r.stand} />;
  if (s.kind === 'equilibrio' && r.pose)
    return <BalancePanel key={s.pose} pose={r.pose} index={s.pose} mode={r.mode} since={r.since} byHand={r.byHand} balance={r.balance} result={r.result} />;
  if (s.kind === 'marcha') return <WalkPanel since={r.mode === 'midiendo' ? r.since : null} tries={r.flow.tries} />;
  if (s.kind === 'silla-una') return <ChairOncePanel watching={r.watching} />;
  if (s.kind === 'silla')
    return <ChairPanel mode={r.mode} count={r.count} since={r.since} stands={r.byHand ? r.taps : (r.chair?.stands ?? 0)} measured={!r.byHand} result={r.result} />;
  if (s.kind === 'riesgo') return <RiskPanel onAnswer={r.answerRisk} say={say} />;
  if (s.kind === 'letra') return <RevealPanel flow={r.flow} />;
  return null;
}

/**
 * Las respuestas de cada momento: una principal y, a lo más, otra más chica.
 * Lo que marca quien acompaña va en su propia tarjeta, con la etiqueta
 * completa para el lector («Iniciar, para quien te acompaña»); la pausa va en
 * la cápsula, y la «Pausa» enorme queda solo cuando no hay nada más que tocar
 * mientras el cuerpo trabaja. Lo mismo se puede decir en voz alta.
 */
function actionsFor(r: Therapy, withCamera: boolean): ReactNode {
  const { s, mode } = r;
  if (r.paused) return (
    <>
      <Boton texto="Seguir" icono="derecha" onPress={r.resume} style={styles.pair} />
      {r.camera ? <Boton texto="Sin cámara" variante="claro" onPress={r.cameraOff} style={styles.pair} /> : null}
    </>
  );
  // «Empezar» hace lo elegido arriba: con cámara (pide el permiso) o sin ella.
  if (r.setup === 'inicio') return (
    <View style={styles.full}>
      <PieAcciones
        principal={{
          texto: 'Empezar',
          icono: 'derecha',
          etiqueta: withCamera ? 'Empezar con cámara' : 'Empezar sin cámara',
          pista: withCamera ? 'Te pedirá permiso para usar la cámara' : 'Quien te acompaña marca las pruebas',
          onPress: () => void r.start(withCamera),
        }}
        secundaria={{ texto: 'Aún no', onPress: r.notReady }}
      />
    </View>
  );
  if (r.setup === 'letras') return <Boton texto="Volver a la prueba" icono="atras" variante="claro" alto={64} onPress={r.closeLetters} style={styles.full} />;
  if (r.setup === 'camara' || s.kind === 'riesgo') return null;

  const pause = <PausaGrande onPress={r.pause} />;
  if (r.setup === 'encuadre') return pause;
  if (s.kind === 'equilibrio') {
    if (mode === 'mira') return (
      <CompanionCard>
        <CompanionButton main label="Iniciar" icon="reloj" onPress={r.startBalance} />
        <CompanionButton label="No puede" onPress={r.noBalance} />
      </CompanionCard>
    );
    if (mode === 'midiendo') return (
      <CompanionCard>
        <CompanionButton main label="Se movió" onPress={r.moved} />
        {!r.byHand && r.slow ? <CompanionButton label="Contar a mano" icon="mano" hint="Lo cuenta quien acompaña" onPress={r.toHand} /> : null}
      </CompanionCard>
    );
    return pause;
  }
  if (s.kind === 'marcha') return (
    <CompanionCard>
      {mode === 'midiendo' ? (
        <CompanionButton main label="Llegó" icon="check" hint="Marca el cruce de los cuatro metros" onPress={r.arrived} />
      ) : (
        <>
          <CompanionButton
            main
            label={r.flow.tries.length > 0 ? 'Otra vez' : 'Iniciar'}
            icon="reloj"
            hint="Marca el inicio de la marcha"
            onPress={r.startWalk}
          />
          {r.flow.tries.length > 0 && r.flow.tries.length < MAX_TRIES
            ? <CompanionButton label="Un intento basta" onPress={r.walkDone} />
            : <CompanionButton label="No puede" onPress={r.notWalking} />}
        </>
      )}
    </CompanionCard>
  );
  if (s.kind === 'silla-una') return (
    <CompanionCard>
      {/* Siempre a la vista: si la cámara no cuenta la subida, quien acompaña la confirma. */}
      <CompanionButton main label="Sí pudo" icon="check" onPress={() => r.answerOnce(true)} />
      <CompanionButton label="No pudo" onPress={() => r.answerOnce(false)} />
    </CompanionCard>
  );
  if (s.kind === 'silla') {
    // En la cuenta regresiva y al anotar el tiempo no hay nada que marcar: queda la «Pausa» enorme.
    if (mode !== 'mira' && mode !== 'midiendo') return pause;
    return (
      <CompanionCard>
        {mode === 'mira' ? <CompanionButton main label="Iniciar cuenta" icon="reloj" hint="Empieza con la persona sentada" onPress={() => r.startChair()} /> : null}
        {mode === 'midiendo' ? r.byHand
          ? <CompanionButton main label="Se paró" hint={`Marca al quedar de pie; van ${r.taps} de 5`} onPress={r.stoodUp} />
          : <CompanionButton main label="Contar a mano" icon="mano" hint="Sigue contando quien acompaña" onPress={r.toHand} /> : null}
        <CompanionButton label="No pudo" onPress={r.chairFailed} />
      </CompanionCard>
    );
  }
  if (s.kind === 'letra') {
    if (r.flow.demo) return <Boton texto="Hacer mi prueba" icono="derecha" onPress={r.again} style={styles.full} />;
    const pick = passportFor(timesOf(r.flow), r.flow.risk);
    // Guardar es lo principal; repetir, un enlace debajo.
    return (
      <View style={styles.full}>
        <PieAcciones
          principal={{ texto: 'Guardar mi letra', icono: 'check', cargando: r.saving, pista: 'Queda en este celular y se marca en Mi rueda', onPress: () => void r.save(pick) }}
          enlace={{ texto: 'Repetir', etiqueta: 'Repetir la prueba', desactivado: r.saving, onPress: r.again }}
        />
      </View>
    );
  }
  return null;
}

/** Lo que dice el globo: corto, como lo diría tu personaje (lo largo lo dice en voz alta). */
function bubbleFor(r: Therapy, saved: boolean): string | null {
  const { s, mode } = r;
  if (r.paused) return 'Pausa. Seguimos cuando quieras.';
  if (r.setup === 'inicio') return saved ? '¿Repetimos tu prueba?' : 'Busquemos tu letra: tres pruebas cortas.';
  if (r.setup === 'letras') return '¿Qué letra te dieron?';
  if (r.setup === 'camara') return 'Preparando la cámara…';
  if (r.setup === 'encuadre') return 'Pon el celular donde te vea entero.';
  if (s.kind === 'equilibrio' && r.pose) return mode === 'mira' ? (r.camera ? `${POSE_NAME[r.pose]}, así. Di «listo» cuando los tengas puestos.` : `${POSE_NAME[r.pose]}, así. Quien te acompaña marca el inicio.`) : mode === 'midiendo' ? 'Aguanta sin mover los pies.' : null;
  if (s.kind === 'marcha') return mode === 'midiendo' ? 'A tu paso, hasta la marca.' : r.flow.tries.length > 0 ? '¿Otra vez? Vale el mejor.' : 'Camina 4 metros, a tu paso.';
  if (s.kind === 'silla-una') return 'Brazos cruzados: párate una vez.';
  if (s.kind === 'silla') return mode === 'mira' ? 'Cinco veces, sin usar las manos.' : null;
  if (s.kind === 'riesgo') return 'Unas preguntas rápidas.';
  return null;
}

function stageLabel(r: Therapy): string {
  if (r.setup === 'encuadre') return 'Tu personaje te muestra dónde poner el celular.';
  if (r.pose) return `Tu personaje muestra la postura: ${POSE_NAME[r.pose]}.`;
  if (r.s.kind === 'marcha') return 'Tu personaje camina por el sendero.';
  if (r.s.kind === 'silla-una' || r.s.kind === 'silla') return 'Tu personaje se para y se sienta con los brazos cruzados.';
  return 'Tu personaje, junto a su silla.';
}

/** Tu lado del dúo (la cámara), como en la Rutina: a la derecha, del alto libre. */
function duetColumn(width: number, free: number): { w: number; h: number; top: number } {
  const w = Math.round(Math.min(width * 0.54, 520));
  const h = Math.round(Math.max(160, Math.min(free - space.sm * 2, (w * 4 * 1.15) / 3)));
  return { w, h, top: Math.max(space.sm, (free - h) / 2) };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sky },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.sm, paddingBottom: space.sm, gap: space.sm },
  note: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: medida.pildora,
    backgroundColor: '#FFFFFF',
    fontFamily: fuente.fuerte,
    fontSize: 18,
    lineHeight: 23,
    color: color.tinta,
    ...sombra.suave,
  },
  duet: { position: 'absolute', right: space.sm, borderRadius: 26, backgroundColor: '#1F2937' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: space.sm, paddingTop: space.xs, paddingHorizontal: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Dos del mismo ancho; si con letra grande no caben, la segunda baja.
  pair: { flexGrow: 1, flexBasis: 140 },
  // A todo lo ancho (también el pie con «Empezar» y «Aún no»).
  full: { flexGrow: 1, flexBasis: '100%' },
});
