import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import type { ActivityProps } from '../types';
import { useVoiceCommands } from '../../../lib/voice';
import { success } from '../../../lib/feedback';
import { color, Enlace, fuente, medida, mezcla, usePresion } from '../../../ui/adn';
import { Icon, type IconName } from '../../../ui/icons';
import { letraValle, Opcion, Placa, VALLE } from './movement-kit';
import { usePassport } from './passport';
import { PASSPORTS, passportLabel } from './passport-model';
import { SeatedGlyph } from './posture-glyphs';
import { CHAIR_LIMIT, type FallRisk, HOLD, passportFor, pointsOf, type Pose, POSES } from './sppb';
import { ArmsCrossedGlyph, FeetGlyph } from './therapy-glyphs';
import { type Flow, MAX_TRIES, timesOf } from './therapy-flow';
import { MeasuredLegend, MeasuredTag, Points, Ring, secondsText, useElapsed } from './therapy-parts';
import type { BalanceState } from './therapy-sensing';
import { movementReply } from './movement-reply';
import { SAY } from './therapy-speech';
import { WHEEL_FOR } from './wheel-routines';

/*
 * Lo que va bajo tu personaje en Mi prueba física: una placa blanca por paso, que se
 * lee de un vistazo (lo demás lo muestra y lo dice tu personaje), y aparte, en
 * su propia tarjeta azul, lo que marca quien acompaña. Los relojes corren
 * dentro de su placa: la pantalla entera no se vuelve a dibujar diez veces por
 * segundo. Nada de esto toca la letra guardada salvo LetterPicker.
 */

export const POSE_NAME: Record<Pose, string> = { juntos: 'Pies juntos', semi: 'Medio paso', tandem: 'En línea' };
/** Lado del anillo de los relojes: grande para verlo de lejos, sin quitarle la pantalla a tu personaje. */
const RING = 120;

/* ---------- Antes de empezar ---------- */

/** Con o sin cámara, antes de empezar: `on` es lo elegido. */
export interface StartCamera {
  available: boolean;
  on: boolean;
  set: (on: boolean) => void;
}

/**
 * Antes de empezar, todo a la vista: tu letra (tocarla elige la que te dieron),
 * lo que hace falta, con o sin cámara (lo elegido, relleno y con visto), cuándo
 * detenerse y el ejemplo. «Empezar» y «Aún no» van abajo.
 */
export function StartPanel({ onLetter, onExample, camera }: { onLetter: () => void; onExample: () => void; camera: StartCamera }) {
  const saved = usePassport();
  const label = saved ? passportLabel(saved) : null;
  return (
    <Placa style={styles.start}>
      <Opcion
        dibujo={
          <Text style={[styles.badgeText, !label && styles.badgeEmpty]} maxFontSizeMultiplier={1}>
            {label ?? '?'}
          </Text>
        }
        texto="Tu letra"
        detalle={label ? 'Tócala para cambiarla' : '¿Ya te la dieron?'}
        final={<Icon name="derecha" size={26} color={VALLE.hondo} />}
        etiqueta={label ? `Tu letra: ${label}` : 'Tu letra: todavía no la sabes'}
        pista="Elige la letra que te dieron en tu consulta"
        onPress={onLetter}
      />
      <View style={styles.needs} accessible accessibilityLabel="Necesitas: alguien a tu lado, una silla firme sin ruedas y 4 metros libres">
        <Need glyph={<Icon name="personas" size={28} color={VALLE.hondo} />} text="Alguien a tu lado" />
        <Need glyph={<SeatedGlyph size={32} />} text="Silla firme, sin ruedas" />
        <Need glyph={<Icon name="zapatilla" size={28} color={VALLE.hondo} />} text="4 metros libres" />
      </View>
      {camera.available ? (
        <View style={styles.pair} accessibilityRole="radiogroup" accessibilityLabel="Cámara">
          <Opcion rol="radio" texto="Con cámara" on={camera.on} etiqueta="Con cámara: mide el equilibrio y la silla" onPress={() => camera.set(true)} style={styles.half} />
          <Opcion rol="radio" texto="Sin cámara" on={!camera.on} etiqueta="Sin cámara: lo marca quien te acompaña" onPress={() => camera.set(false)} style={styles.half} />
        </View>
      ) : null}
      <View style={styles.careRow}>
        <Icon name="alerta" size={22} color={color.peligro} />
        <Text style={styles.care}>Si sientes dolor, mareo o falta de aire, detente.</Text>
      </View>
      <Enlace texto="Ver ejemplo" etiqueta="Ver ejemplo: una prueba ya hecha" onPress={onExample} />
    </Placa>
  );
}

function Need({ glyph, text }: { glyph: ReactNode; text: string }) {
  return (
    <View style={styles.need}>
      <View style={styles.needGlyph}>{glyph}</View>
      <Text style={styles.needText} maxFontSizeMultiplier={1.3}>
        {text}
      </Text>
    </View>
  );
}

/** Las seis letras, tres por fila; la tuya marcada. Tocar una la guarda. */
export function LetterPicker({ onPick }: { onPick: (p: { wheel: (typeof PASSPORTS)[number]['wheel']; plus: boolean }) => void }) {
  const saved = usePassport();
  return (
    <Placa>
      <View style={styles.letters} accessibilityRole="radiogroup" accessibilityLabel="¿Qué letra te dieron?">
        {PASSPORTS.map((p) => {
          const label = passportLabel(p);
          const on = saved?.wheel === p.wheel && saved.plus === p.plus;
          return (
            <Opcion key={label} letra rol="radio" texto={label} on={on} etiqueta={`Mi letra es ${label}`} onPress={() => onPick(p)} style={styles.letter} />
          );
        })}
      </View>
    </Placa>
  );
}

/** Para qué la cámara, en dos líneas. */
export function CameraPanel() {
  return (
    <Placa fila>
      <View style={styles.iconDisc}>
        <Icon name="camara" size={34} color={VALLE.hondo} />
      </View>
      <View style={styles.grow}>
        <Text style={letraValle.fuerte} maxFontSizeMultiplier={1.3}>
          Mide el equilibrio y la silla
        </Text>
        <Text style={letraValle.suave} maxFontSizeMultiplier={1.3}>
          Queda en tu celular: no se guarda video.
        </Text>
      </View>
    </Placa>
  );
}

/* ---------- Equilibrio ---------- */

export function BalancePanel({
  pose,
  index,
  mode,
  since,
  byHand,
  balance,
  result,
}: {
  pose: Pose;
  index: number;
  mode: 'mira' | 'cuenta' | 'midiendo' | 'hecho';
  since: number | null;
  byHand: boolean;
  balance: BalanceState | null;
  result: { seconds: number | null; measured: boolean } | null;
}) {
  const dots = (
    <View style={styles.dots} accessibilityLabel={`Postura ${index + 1} de ${POSES.length}`}>
      {POSES.map((p, i) => (
        <View key={p} style={[styles.dot, i < index && styles.dotDone, i === index && styles.dotNow]} />
      ))}
    </View>
  );
  if (mode === 'mira')
    return (
      <Placa fila etiqueta={`${POSE_NAME[pose]}, diez segundos. Postura ${index + 1} de ${POSES.length}`}>
        <View style={styles.glyphDisc}>
          <FeetGlyph pose={pose} size={72} />
        </View>
        <View style={styles.grow}>
          <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
            {POSE_NAME[pose]}
          </Text>
          <View style={styles.inline}>
            {dots}
            <Text style={letraValle.suave} maxFontSizeMultiplier={1.3}>
              {HOLD} segundos
            </Text>
          </View>
        </View>
      </Placa>
    );
  if (mode === 'hecho' && result)
    return (
      <Placa fila etiqueta={`${POSE_NAME[pose]}: ${secondsText(result.seconds ?? 0)}`}>
        <Ring size={RING} progress={(result.seconds ?? 0) / HOLD} done={(result.seconds ?? 0) >= HOLD}>
          {(result.seconds ?? 0) >= HOLD ? (
            <Animated.View entering={ZoomIn.springify().damping(10)} style={styles.check}>
              <Icon name="check" size={38} color="#FFFFFF" />
            </Animated.View>
          ) : (
            <Text style={styles.ringSmall} maxFontSizeMultiplier={1}>
              {secondsText(result.seconds ?? 0)}
            </Text>
          )}
        </Ring>
        <View style={styles.grow}>
          <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
            {(result.seconds ?? 0) >= HOLD ? '¡10 segundos!' : 'Se movió'}
          </Text>
          <MeasuredTag measured={result.measured} />
        </View>
      </Placa>
    );
  // Midiendo: con cámara cuenta desde que te ve quieto; a mano, desde «Iniciar».
  const start = byHand ? since : balance?.kind === 'contando' ? balance.start : null;
  const status = byHand ? 'Aguanta sin moverte' : !balance || balance.kind === 'buscando' ? 'Ponte de pie donde te vea' : balance.kind === 'quieto' ? 'Quieto…' : 'Aguanta sin moverte';
  return <HoldClock pose={pose} start={start} status={status} measured={!byHand} dots={dots} />;
}

function HoldClock({ pose, start, status, measured, dots }: { pose: Pose; start: number | null; status: string; measured: boolean; dots: ReactNode }) {
  const elapsed = Math.min(HOLD, useElapsed(start));
  const left = start === null ? HOLD : Math.max(0, Math.ceil(HOLD - elapsed));
  return (
    <Placa fila>
      <Ring size={RING} progress={elapsed / HOLD}>
        <Animated.Text key={left} entering={ZoomIn.duration(160)} style={[styles.ringBig, start === null && styles.ringWait]} maxFontSizeMultiplier={1} accessibilityLiveRegion="polite">
          {left}
        </Animated.Text>
      </Ring>
      <View style={styles.grow}>
        <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
          {POSE_NAME[pose]}
        </Text>
        <Text style={letraValle.fuerte} maxFontSizeMultiplier={1.2} accessibilityLiveRegion="polite">
          {status}
        </Text>
        <View style={styles.inline}>
          {dots}
          <MeasuredTag measured={measured} />
        </View>
      </View>
    </Placa>
  );
}

/* ---------- Caminar ---------- */

export function WalkPanel({ since, tries }: { since: number | null; tries: readonly number[] }) {
  const elapsed = useElapsed(since);
  const running = since !== null;
  const shown = running ? elapsed : (tries[tries.length - 1] ?? 0);
  return (
    <Placa fila>
      <View style={styles.grow}>
        <Text style={letraValle.titulo} maxFontSizeMultiplier={1.2}>
          4 metros
        </Text>
        <Text
          style={[styles.clock, running && styles.clockRunning]}
          maxFontSizeMultiplier={1.15}
          accessibilityLabel={`Tiempo: ${secondsText(shown)}`}
        >
          {secondsText(shown)}
        </Text>
        <MeasuredTag measured={false} />
      </View>
      {tries.length > 0 ? (
        <View style={styles.tries}>
          {tries.map((t, i) => (
            <Animated.View key={i} entering={ZoomIn.springify().damping(12)} style={styles.tryChip}>
              <Text style={styles.tryText} maxFontSizeMultiplier={1.3}>
                {i + 1}.º {secondsText(t, 2)}
              </Text>
            </Animated.View>
          ))}
          {tries.length < MAX_TRIES && !running ? (
            <Text style={letraValle.suave} maxFontSizeMultiplier={1.3}>
              Vale el mejor
            </Text>
          ) : null}
        </View>
      ) : null}
    </Placa>
  );
}

/* ---------- Silla ---------- */

export function ChairOncePanel({ watching }: { watching: boolean }) {
  return (
    <Placa fila etiqueta={`Una vez, sin manos.${watching ? ' La cámara te mira.' : ''}`}>
      <View style={styles.glyphDisc}>
        <ArmsCrossedGlyph size={64} standing />
      </View>
      <View style={styles.grow}>
        <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
          Una vez, sin manos
        </Text>
        {watching ? <MeasuredTag measured /> : null}
      </View>
    </Placa>
  );
}

export const CHAIR_REPS = 5;

export function ChairPanel({
  mode,
  count,
  since,
  stands,
  measured,
  result,
}: {
  mode: 'mira' | 'cuenta' | 'midiendo' | 'hecho';
  count: number | null;
  since: number | null;
  stands: number;
  measured: boolean;
  result: { seconds: number | null; measured: boolean } | null;
}) {
  if (mode === 'mira')
    return (
      <Placa fila etiqueta="Cinco veces, lo más rápido que puedas, sin manos">
        <View style={styles.glyphDisc}>
          <ArmsCrossedGlyph size={64} />
        </View>
        <View style={styles.grow}>
          <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
            {CHAIR_REPS} veces, sin manos
          </Text>
          <Text style={letraValle.suave} maxFontSizeMultiplier={1.3}>
            Lo más rápido que puedas
          </Text>
        </View>
      </Placa>
    );
  if (mode === 'cuenta')
    return (
      <Placa style={styles.center}>
        <Animated.Text key={count ?? 0} entering={ZoomIn.springify().damping(12)} style={styles.countdown} maxFontSizeMultiplier={1} accessibilityLiveRegion="assertive">
          {count && count > 0 ? count : '¡Ya!'}
        </Animated.Text>
      </Placa>
    );
  if (mode === 'hecho' && result)
    return (
      <Placa fila etiqueta={result.seconds === null ? 'No pudo' : `Cinco veces en ${secondsText(result.seconds, 2)}`}>
        <Ring size={RING} progress={result.seconds === null ? stands / CHAIR_REPS : 1} done={result.seconds !== null}>
          {result.seconds === null ? (
            <Text style={styles.ringMid} maxFontSizeMultiplier={1}>
              {stands}/{CHAIR_REPS}
            </Text>
          ) : (
            <Animated.View entering={ZoomIn.springify().damping(10)} style={styles.check}>
              <Icon name="check" size={38} color="#FFFFFF" />
            </Animated.View>
          )}
        </Ring>
        <View style={styles.grow}>
          {result.seconds === null ? (
            <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
              No pudo
            </Text>
          ) : (
            <Text style={[styles.clock, styles.clockRunning]} maxFontSizeMultiplier={1.15}>
              {result.seconds > CHAIR_LIMIT ? '+1 min' : secondsText(result.seconds, 2)}
            </Text>
          )}
          {result.seconds === null ? null : <MeasuredTag measured={result.measured} />}
        </View>
      </Placa>
    );
  return <ChairClock since={since} stands={stands} measured={measured} />;
}

function ChairClock({ since, stands, measured }: { since: number | null; stands: number; measured: boolean }) {
  const elapsed = useElapsed(since);
  return (
    <Placa fila>
      <Ring size={RING} progress={stands / CHAIR_REPS}>
        <Animated.Text key={stands} entering={ZoomIn.springify().damping(12)} style={styles.ringMid} maxFontSizeMultiplier={1} accessibilityLabel={`Van ${stands} de ${CHAIR_REPS}`}>
          {stands}/{CHAIR_REPS}
        </Animated.Text>
      </Ring>
      <View style={styles.grow}>
        <Text style={letraValle.titulo} maxFontSizeMultiplier={1.2}>
          {CHAIR_REPS} veces, sin manos
        </Text>
        <Text style={[styles.clock, styles.clockRunning]} maxFontSizeMultiplier={1.15}>
          {secondsText(elapsed)}
        </Text>
        <MeasuredTag measured={measured} />
      </View>
    </Placa>
  );
}

/* ---------- Pausa ---------- */

export function PausePanel() {
  return (
    <Placa fila etiqueta="Pausa. Descansa y seguimos cuando quieras.">
      <View style={[styles.iconDisc, styles.restDisc]}>
        <Icon name="corazon" size={34} color={color.peligro} />
      </View>
      <View style={styles.grow}>
        <Text style={letraValle.grande} maxFontSizeMultiplier={1.2}>
          Pausa
        </Text>
        <Text style={letraValle.suave} maxFontSizeMultiplier={1.3}>
          Si algo duele, no sigas hoy.
        </Text>
      </View>
    </Placa>
  );
}

/* ---------- Quien acompaña ---------- */

const ACOMPANA = { fondo: mezcla(color.marca, 0.88), borde: mezcla(color.marca, 0.62), texto: color.marcaHonda } as const;

/**
 * Lo que marca quien acompaña (iniciar, llegó, se movió, sí pudo…), aparte y en
 * azul: nunca se confunde con la «Pausa» ni con lo que responde la persona.
 */
export function CompanionCard({ children }: { children: ReactNode }) {
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.companion}>
      <View style={styles.companionHead}>
        <Icon name="personas" size={28} color={ACOMPANA.texto} />
        <Text style={styles.companionTitle} accessibilityRole="header">
          Para quien te acompaña
        </Text>
      </View>
      <View style={styles.companionRow}>{children}</View>
    </Animated.View>
  );
}

/**
 * Botón de quien acompaña: corto a la vista («Iniciar»), con su etiqueta
 * completa para el lector («Acompañante: iniciar»). `main`: el de la marca
 * principal de ese momento, relleno.
 */
/**
 * Botón de quien acompaña. Se anuncia con el texto visible primero («Iniciar, para quien te
 * acompaña»): así «toca Iniciar» por Voice Access lo encuentra y se sabe para quién es.
 */
export function CompanionButton({ label, a11y, hint, icon, main = false, onPress, style }: { label: string; a11y?: string; hint?: string; icon?: IconName; main?: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.97 });
  const ink = main ? '#FFFFFF' : color.tinta;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? `${label}, para quien te acompaña`}
      accessibilityHint={hint}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
      style={[styles.companionButtonWrap, style]}
    >
      <Animated.View style={[styles.companionButton, main && styles.companionMain, estilo]}>
        {icon ? <Icon name={icon} size={26} color={ink} /> : null}
        <Text style={[styles.companionLabel, { color: ink }]} numberOfLines={2}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/* ---------- Caídas y memoria (solo si cambian la letra) ---------- */

export function RiskPanel({ onAnswer, say }: { onAnswer: (risk: FallRisk) => void; say: ActivityProps['say'] }) {
  const [falls, setFalls] = useState<FallRisk['falls'] | null>(null);
  const [doctor, setDoctor] = useState<boolean | null>(null);
  const askingDoctor = falls === 1 && doctor === null;
  const askingMemory = falls !== null && !askingDoctor;
  const answerMemory = (memory: boolean) => {
    if (askingMemory) onAnswer({ falls, doctor: falls === 1 && doctor === true, memory });
  };
  const selectFalls = (n: FallRisk['falls']) => {
    setFalls(n);
    setDoctor(null);
  };
  const fallsChoices = [
    { value: 0, label: '0', phrases: ['cero', 'ninguna', 'ninguna caida'] },
    { value: 1, label: '1', phrases: ['uno', 'una', 'una caida'] },
    { value: 2, label: '2 o más', phrases: ['dos', 'dos o mas', 'mas de una', 'varias'] },
  ] as const;
  const question = falls === null ? `${SAY.riesgo} ¿Cuántas caídas tuviste en el último año?` :
    askingDoctor ? '¿Necesitaste atención médica por esa caída?' : '¿Te han diagnosticado problemas de memoria?';
  useEffect(() => { void say(question); }, [question, say]);
  const answer = askingDoctor ? setDoctor : answerMemory;
  useVoiceCommands(falls === null
    ? fallsChoices.map((c) => ({ phrases: [c.label, ...c.phrases], label: c.label, run: () => selectFalls(c.value) }))
    : [
      movementReply(['si'], 'Sí', () => answer(true)),
      movementReply(['no'], 'No', () => answer(false)),
    ],
  );
  return (
    <Placa>
      <Question title="Caídas en el último año">
        {fallsChoices.map(({ value, label }) => <Pick key={value} label={label} on={falls === value} onPress={() => selectFalls(value)} />)}
      </Question>
      {falls === 1 ? (
        <Animated.View entering={FadeIn.duration(200)}>
          <Question title="¿Necesitó médico?">
            <Pick label="Sí" on={doctor === true} onPress={() => setDoctor(true)} />
            <Pick label="No" on={doctor === false} onPress={() => setDoctor(false)} />
          </Question>
        </Animated.View>
      ) : null}
      {askingMemory ? (
        <Question title="¿Problemas de memoria diagnosticados?">
          <Pick label="Sí" on={false} onPress={() => answerMemory(true)} />
          <Pick label="No" on={false} onPress={() => answerMemory(false)} />
        </Question>
      ) : null}
    </Placa>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.question} accessibilityRole="radiogroup" accessibilityLabel={title}>
      <Text style={letraValle.fuerte} maxFontSizeMultiplier={1.3}>
        {title}
      </Text>
      <View style={styles.picks}>{children}</View>
    </View>
  );
}

function Pick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Opcion rol="radio" vertical texto={label} on={on} onPress={onPress} style={styles.pick} />;
}

/* ---------- La letra ---------- */

export function RevealPanel({ flow }: { flow: Flow }) {
  const times = timesOf(flow);
  const points = pointsOf(times);
  const label = passportLabel(passportFor(times, flow.risk));
  const wheel = passportFor(times, flow.risk).wheel;
  useEffect(() => {
    if (!flow.demo) success();
  }, [flow.demo]);
  // Quién lo midió, tal cual: el ejemplo no lo dice (no lo midió nadie).
  const by = (measured: boolean) => (flow.demo ? undefined : measured);
  const rows = [
    { label: 'Equilibrio', points: points.balance, measured: by(flow.measured.balance.length > 0 && flow.measured.balance.every(Boolean)) },
    { label: 'Caminar', points: points.gait, note: times.gait === null ? 'no pudo' : secondsText(times.gait, 2), measured: by(false) },
    {
      label: 'Silla',
      points: points.chair,
      note: times.chair === null ? 'no pudo' : times.chair > CHAIR_LIMIT ? '+1 min' : secondsText(times.chair, 2),
      measured: by(flow.measured.chair),
    },
  ];
  return (
    <Placa>
      <View style={styles.letterRow} accessible accessibilityLabel={`${flow.demo ? 'Ejemplo. La letra sería' : 'Tu letra sería'} ${label}. ${points.total} de 12 puntos. ${WHEEL_FOR[wheel]} Solo orienta: la confirma quien te atiende.`}>
        <Animated.View entering={ZoomIn.delay(150).springify().damping(9)} style={styles.bigBadge}>
          <Text style={styles.bigBadgeText} maxFontSizeMultiplier={1}>
            {label}
          </Text>
        </Animated.View>
        <View style={styles.grow}>
          {flow.demo ? (
            <View style={styles.demoTag}>
              <Text style={styles.demoText} maxFontSizeMultiplier={1.2}>
                EJEMPLO
              </Text>
            </View>
          ) : null}
          <Text style={letraValle.titulo} maxFontSizeMultiplier={1.3}>
            {flow.demo ? 'La letra sería' : 'Tu letra sería'} · {points.total} de 12
          </Text>
          {/* Solo orienta: no es un diagnóstico ni la letra de nadie más que quien te atiende. */}
          <Text style={letraValle.suave} maxFontSizeMultiplier={1.3}>
            Solo orienta: la confirma quien te atiende.
          </Text>
        </View>
      </View>
      <Points rows={rows} />
      {flow.demo ? null : <MeasuredLegend />}
    </Placa>
  );
}

/** Lo que entra bajo tu personaje: si con letra grande no cabe, la placa se desplaza. */
export function DockScroll({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={fontScale > 1}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1, marginHorizontal: -10 },
  scrollBody: { gap: 10, paddingTop: 4, paddingBottom: 8, paddingHorizontal: 10 },
  grow: { flex: 1, minWidth: 0, gap: 4 },
  center: { alignItems: 'center', justifyContent: 'center' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4 },
  badgeText: { fontFamily: fuente.titulo, fontSize: 26, lineHeight: 30, color: VALLE.hondo },
  badgeEmpty: { color: color.tinta2 },
  // Antes de empezar todo cabe sin bajar la pantalla: un poco menos de aire entre las partes.
  start: { gap: 8, paddingVertical: 12 },
  needs: { flexDirection: 'row', gap: 6 },
  need: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  needGlyph: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.suave },
  needText: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 21, color: VALLE.hondo, textAlign: 'center' },
  // Con o sin cámara, una al lado de la otra; con letra grande, la segunda baja.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
  careRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  care: { flex: 1, minWidth: 0, fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 22, color: color.peligro },
  letters: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Tres por fila con cualquier letra: el texto es corto («B+»), así que no se corta.
  letter: { flexGrow: 1, flexBasis: '28%' },
  iconDisc: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.suave },
  restDisc: { backgroundColor: color.peligroSuave },
  glyphDisc: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.suave },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: color.linea },
  dotDone: { backgroundColor: color.ok },
  dotNow: { width: 30, backgroundColor: VALLE.fuerte },
  check: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: color.ok },
  ringBig: { fontFamily: fuente.titulo, fontSize: 58, lineHeight: 66, color: VALLE.hondo, fontVariant: ['tabular-nums'] },
  ringWait: { color: color.linea },
  ringMid: { fontFamily: fuente.titulo, fontSize: 36, lineHeight: 42, color: VALLE.hondo },
  ringSmall: { fontFamily: fuente.titulo, fontSize: 26, lineHeight: 32, color: VALLE.hondo },
  clock: { fontFamily: fuente.titulo, fontSize: 52, lineHeight: 58, color: color.tinta2, fontVariant: ['tabular-nums'] },
  clockRunning: { color: VALLE.hondo },
  countdown: { fontFamily: fuente.titulo, fontSize: 96, lineHeight: 108, color: VALLE.hondo },
  tries: { alignItems: 'flex-end', gap: 6 },
  tryChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: medida.pildora, backgroundColor: VALLE.suave },
  tryText: { fontFamily: fuente.titulo, fontSize: 18, lineHeight: 22, color: VALLE.hondo },
  companion: {
    flexBasis: '100%',
    gap: 10,
    padding: 12,
    borderRadius: 24,
    backgroundColor: ACOMPANA.fondo,
    borderWidth: 2,
    borderBottomWidth: 6,
    borderColor: ACOMPANA.borde,
  },
  companionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  companionTitle: { flexShrink: 1, fontFamily: fuente.titulo, fontSize: 18, lineHeight: 22, color: ACOMPANA.texto },
  companionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  companionButtonWrap: { flexGrow: 1, flexBasis: 130 },
  companionButton: {
    flexGrow: 1,
    minHeight: medida.toque,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: medida.pildora,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 5,
    borderBottomColor: ACOMPANA.borde,
  },
  companionMain: { backgroundColor: color.marca, borderBottomColor: color.marcaHonda },
  companionLabel: { flexShrink: 1, fontFamily: fuente.titulo, fontSize: 19, lineHeight: 23, textAlign: 'center' },
  question: { gap: 8 },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pick: { flexGrow: 1, flexBasis: 72 },
  letterRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  bigBadge: {
    minWidth: 84,
    height: 84,
    paddingHorizontal: 8,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: VALLE.fuerte,
    borderWidth: 4,
    borderColor: color.sol,
    borderBottomWidth: 7,
    borderBottomColor: VALLE.canto,
  },
  bigBadgeText: { fontFamily: fuente.titulo, fontSize: 38, lineHeight: 46, color: '#FFFFFF' },
  demoTag: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 2, borderRadius: medida.pildora, backgroundColor: color.premio, borderWidth: 2, borderColor: color.solBorde },
  demoText: { fontFamily: fuente.titulo, fontSize: 16, lineHeight: 20, letterSpacing: 1.2, color: '#7A4E00' },
});
