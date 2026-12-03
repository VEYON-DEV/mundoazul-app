import { ISLANDS } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { smartCameraAvailable } from '../../../../modules/smart-camera';
import { useVoice } from '../../../lib/voice';
import { useCompanionOnStage } from '../../../lib/voice/companion-stage';
import { colors, shadow, space } from '../../../theme';
import { color, fuente, medida, sombra } from '../../../ui/adn';
import { ActivityHeader } from '../ActivityHeader';
import type { ActivityProps } from '../types';
import { ExerciseStage, type StagePoint, type StageScene } from './ExerciseStage';
import { PlacementGuide } from './phone-placement';
import { PoseDuet } from './PoseDuet';
import { routineActions } from './routine-actions';
import { restAfter, ROUTINE_MINUTES, type Level, type Phase } from './routine-model';
import { CheckPanel, ExplainPanel, FinishPanel, PracticePanel, RestPanel } from './routine-panels';
import { CameraInvite, LevelChoice, RutinaInicio } from './routine-start';
import { RoutineTools } from './routine-tools';
import { brief, lineRoom, SpatialLine } from './SpatialLine';
import { useMovementMusic } from './use-movement-music';
import { useRoutineController } from './use-routine-controller';

const VALLE = ISLANDS.find((i) => i.id === 'movimiento')!.color;
/** Momentos en que la cápsula ofrece «Pausa»: los mismos en que abajo está la pausa grande. */
const PAUSABLE = new Set<Phase['kind']>(['encuadre', 'listo', 'demostracion', 'preparado', 'ejercicio', 'descanso', 'comprobacion']);
/** Lo de abajo no pasa de esta parte de la pantalla: arriba siempre se ve tu personaje. */
const SHEET_SHARE = 0.56;
/** Neblina clara bajo el encabezado y bajo las respuestas: el escenario se funde con ellos. */
const HAZE_TOP = ['rgba(255,255,255,0.96)', 'rgba(255,255,255,0.82)', 'rgba(255,255,255,0)'] as const;
const HAZE_BOTTOM = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.85)'] as const;
/** Cuánto se extiende la neblina más allá de los controles, sin taparlos para el encuadre. */
const HAZE_FADE = 36;
/** El globo nunca le quita a tu personaje más que esta parte de la franja libre. */
const LINE_SHARE = 0.4;

/*
 * Rutina suave: fuerza, equilibrio y movilidad con una silla firme. Tu propio
 * personaje enseña cada ejercicio en 3D, a pantalla completa en el Valle: lo
 * explica, lo muestra una vez sin contar y después lo hace contigo. Arriba,
 * sobre una neblina clara, quedan la cápsula con en qué ejercicio vas y el
 * micrófono; justo bajo sus pies, solo lo que respondes o tocas (una placa
 * blanca con el nombre del ejercicio, cómo se hace y su contador en un anillo,
 * y una «Pausa» enorme mientras te mueves). Su globo no pasa de tres renglones
 * ni repite lo que ya dice la placa. Sin cámara, tu
 * personaje lleva un ritmo de guía y al final te pregunta si lo hiciste.
 * Con cámara la pantalla se arma como Mi casa: tu personaje a la izquierda,
 * tu cámara grande a la derecha y abajo lo justo (el celular queda a unos
 * pasos, así que sin globo ni frases de apoyo); antes del primer ejercicio,
 * tu personaje enseña dónde poner el celular. El estado vive en
 * useRoutineController; aquí solo se compone la pantalla.
 *
 * En qué se basa:
 *  - OMS 2020 (actividad física en personas mayores): actividad multicomponente
 *    de fuerza y equilibrio al menos 3 días por semana para prevenir caídas.
 *  - Vivifrail: calentamiento, sentarse y pararse; series de 8-10 repeticiones
 *    lentas, con apoyo cuando hace falta; versión sentada para quien aún no
 *    puede de pie.
 *  - Programa Otago: extensión de rodilla sentado y pierna al costado agarrado
 *    de una silla firme; respiración para terminar.
 *  - CDC STEADI: fuerza y equilibrio previenen caídas; silla firme, sin ruedas,
 *    contra la pared. Dolor de pecho, mareo o falta de aire: detenerse.
 */

export default function Rutina(props: ActivityProps) {
  const { say: tell, activity, onExit } = props;
  // Lo último que dijo tu personaje y en qué momento de la rutina: al pasar al
  // siguiente, el globo no repite lo del anterior.
  const [line, setLine] = useState<{ text: string; phase: string } | null>(null);
  const phase = useRef('');
  const say = useCallback(
    (text: string) => {
      setLine({ text, phase: phase.current });
      // Las etapas avanzan cuando de verdad terminó de hablar.
      return tell(text);
    },
    [tell],
  );
  const r = useRoutineController({ ...props, say });
  useLayoutEffect(() => {
    phase.current = r.phaseKey;
  });
  const { p, ex, s } = r;
  // Un aviso de la cámara se ve en la etapa en que apareció: «estamos en pausa» no sigue al retomar.
  const [note, setNote] = useState<{ text: string; phase: string } | null>(null);
  useEffect(() => setNote(r.cameraNote ? { text: r.cameraNote, phase: phase.current } : null), [r.cameraNote]);
  const cameraNote = note?.phase === r.phaseKey ? note.text : null;
  const voice = useVoice();
  const music = useMovementMusic(r.focused && !r.choosing);
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const [topH, setTopH] = useState(0);
  const [sheetH, setSheetH] = useState(0);
  const [lineH, setLineH] = useState(0);
  const anchor = useSharedValue<StagePoint>({ x: width / 2, y: height * 0.3 });
  const duet = r.duet && p.kind !== 'fin';
  const col = duet ? duetColumn(width, height - topH - sheetH) : null;
  const room = duet ? 0 : Math.min(lineRoom(lineH, fontScale), (height - topH - sheetH) * LINE_SHARE);
  const band = { top: topH + room, bottom: sheetH, right: col ? col.w + space.sm * 2 : 0 };
  // La tarjeta del asistente se pone debajo de Salir y del micrófono, sin otro retrato 3D.
  useCompanionOnStage(r.focused && topH ? { top: topH } : null);

  // La respiración guiada no corre mientras conversas con tu personaje.
  const breathing = r.focused && !voice.interacting;
  let body: ReactNode = null;
  if (p.kind === 'inicio') body = r.wheel.picking ? (
    <LevelChoice selected={null} chosen={r.selectedWheel} wheel={r.wheel} onPick={r.selectForm} />
  ) : (
    <RutinaInicio
      form={r.form}
      wheel={r.wheel}
      chosen={r.selectedWheel}
      onPick={r.selectForm}
      camera={{ available: smartCameraAvailable, on: r.withCamera, set: r.setWithCamera }}
      company={r.selectedWheel?.plus === true}
      planned={r.plannedLevel ?? null}
    />
  );
  else if (p.kind === 'camara') body = <CameraInvite available />;
  else if (p.kind === 'encuadre') body = r.framingPaused
    ? <Text style={styles.paused}>Pausa. Si algo duele, no sigas hoy.</Text>
    : <PlacementGuide stand={r.stand} />;
  else if (p.kind === 'listo' || p.kind === 'demostracion' || p.kind === 'preparado')
    body = <ExplainPanel ex={ex} kind={p.kind} speech={r.speechStatus} company={r.company} compact={duet} />;
  else if (p.kind === 'ejercicio' || p.kind === 'pausa')
    body = (
      <PracticePanel
        ex={ex}
        next={r.next}
        resume={p.kind === 'pausa' ? p.resume : null}
        reps={s.reps}
        guidedReps={r.guidedReps}
        counting={r.poseCounts}
        active={breathing}
        compact={duet}
      />
    );
  else if (p.kind === 'comprobacion') body = <CheckPanel ex={ex} />;
  else if (p.kind === 'descanso')
    body = r.next ? (
      // Cuenta solo cuando nadie habla; al llegar a cero pasa al siguiente, nunca antes de que termine la frase.
      <RestPanel key={r.phaseKey} next={r.next} seconds={restAfter(ex)} company={r.company} active={r.focused && !r.busy && r.speechStatus !== 'pending'} onDone={r.resume} />
    ) : null;
  const said = line?.phase === r.phaseKey ? line.text : null;
  // Al final, lo que tu personaje dijo y no cupo en su globo (en una rueda, cuánto caminar) va en la placa.
  if (p.kind === 'fin') body = <FinishPanel done={r.steps.done.length} total={r.steps.total} note={said ? brief(said).rest : undefined} />;
  const actions = routineActions(r);
  const spoken = r.choosing && r.wheel.picking ? (r.wheel.saved ? '¿Cuál hacemos hoy?' : '¿Qué letra te dieron?') : bubbleFor(p.kind, said, r.plannedLevel);

  return (
    <View style={styles.root}>
      <ExerciseStage
        config={r.avatar}
        activity={r.move}
        scene={r.scene}
        view={r.view}
        // Por etapa (y por lugar del celular): la demostración y la práctica empiezan su ciclo desde cero.
        exerciseKey={`${s.level}-${r.phaseKey}${r.placing ? `-${r.stand}` : ''}`}
        onRep={r.onAvatarRep}
        stand={r.stand}
        label={stageLabel(p.kind, ex.title, r.scene)}
        band={band}
        anchor={anchor}
      />

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none" onLayout={(e) => setTopH(e.nativeEvent.layout.height)}>
        <LinearGradient pointerEvents="none" colors={HAZE_TOP} locations={[0, 0.6, 1]} style={[StyleSheet.absoluteFill, { bottom: -HAZE_FADE }]} />
        {/* Al elegir se ven los minutos publicados; después, los de la forma elegida. */}
        <ActivityHeader
          activity={activity}
          onExit={onExit}
          floating
          minutes={r.choosing ? activity.minutes : ROUTINE_MINUTES[s.level]}
          // Mientras la haces, la cápsula muestra en qué ejercicio vas; al tocarla, «Pausa» y «Salir».
          vivo={r.choosing ? null : { hecho: p.kind === 'fin' ? r.steps.total : Math.min(r.steps.current + 1, r.steps.total), total: r.steps.total }}
          {...(PAUSABLE.has(p.kind) ? { onPausa: r.pause } : {})}
        />
        {p.kind === 'pausa' ? (
          <RoutineTools
            camera={col ? { onOff: r.toggleDuet } : null}
            music={music}
          />
        ) : null}
        {cameraNote ? (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {cameraNote}
          </Text>
        ) : null}
      </View>

      {spoken && topH && !duet ? <SpatialLine text={spoken} anchor={anchor} top={topH} right={band.right} width={width} onHeight={setLineH} /> : null}

      {col && topH ? (
        <View style={[styles.duet, shadow.card, { top: topH + col.top, width: col.w, height: col.h }]}>
          <PoseDuet
            // En el descanso ya se prepara el encuadre del que sigue.
            exercise={r.duetMove}
            needs={r.framing}
            counting={r.poseCounts}
            active={r.practiceActive}
            exerciseKey={`${s.level}-${r.i}`}
            onRep={r.onPoseRep}
            onSeen={r.onSeen}
            onUnavailable={r.cameraUnavailable}
            color={VALLE}
          />
        </View>
      ) : null}

      <View style={[styles.dock, { maxHeight: height * SHEET_SHARE, paddingBottom: insets.bottom + space.sm }]} onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}>
        <LinearGradient pointerEvents="none" colors={HAZE_BOTTOM} style={[StyleSheet.absoluteFill, { top: -HAZE_FADE }]} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
        {actions ? (
          <Animated.View key={p.kind === 'listo' ? `listo-${r.speechStatus}` : p.kind} entering={FadeIn.duration(220)} style={styles.actions}>
            {actions}
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Lo que dice el globo: corto, como lo diría tu personaje. Al explicar no hay
 * globo: el «cómo» ya está en la placa de abajo (también para quien no lo oye)
 * y no se repite. Después, lo último que dijo. Con la forma de tu plan no
 * pregunta: la tarjeta ya es la de tu plan.
 */
function bubbleFor(kind: Phase['kind'], said: string | null, plannedLevel?: Level | null): string | null {
  if (kind === 'inicio') return said ?? (plannedLevel ? 'Hoy seguimos tu plan. ¿Todo listo para empezar?' : '¿Todo listo para empezar?');
  if (kind === 'camara') return smartCameraAvailable ? '¿Lo hacemos juntos?' : 'Te acompaño con un ritmo de guía.';
  if (kind === 'listo') return null;
  if (kind === 'demostracion') return 'Mira: así se hace.';
  if (kind === 'preparado') return 'Ahora tú. Empezamos al terminar la explicación.';
  if (kind === 'comprobacion') return '¿Lo hiciste?';
  if (kind === 'ejercicio') return said ?? 'Hazlo conmigo.';
  return said;
}

function stageLabel(kind: Phase['kind'], title: string, scene: StageScene): string {
  if (kind === 'demostracion') return `Tu personaje te muestra el ejercicio: ${title}.`;
  if (kind === 'ejercicio') return `Tu personaje hace el ejercicio contigo: ${title}.`;
  return scene === 'camino' ? 'Tu personaje, de pie en el camino.' : 'Tu personaje, junto a su silla.';
}

/**
 * Tu lado del dúo (la cámara), como la hoja de Mi casa: la mitad derecha, del
 * alto libre. Casi del formato del cuadro de pie (3:4, un poco más alto): más
 * angosto recortaría los brazos abiertos; más bajo, la cabeza o los pies.
 */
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
  paused: {
    overflow: 'hidden',
    padding: 16,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 6,
    borderBottomColor: 'rgba(14,27,61,0.08)',
    fontFamily: fuente.fuerte,
    fontSize: 19,
    lineHeight: 25,
    color: color.tinta,
  },
  duet: { position: 'absolute', right: space.sm, borderRadius: 26, backgroundColor: '#1F2937' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: space.sm, paddingTop: space.xs, paddingHorizontal: space.sm },
  // Sin recortar la sombra de las placas a los costados.
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -space.sm },
  scrollBody: { gap: space.sm, paddingTop: 4, paddingBottom: 8, paddingHorizontal: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
