import { useEffect, useEffectEvent, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { Anillo, color, fuente, medida, usePresion } from '../../../ui/adn';
import { Icon, type IconName } from '../../../ui/icons';
import { postureOf } from '../../../world/person-anim';
import { letraValle, Placa, Rotulo, VALLE } from './movement-kit';
import { BreathGuide, GuideCount, RepCount } from './routine-gauges';
import { type Exercise, type ExercisePhase, sceneFor } from './routine-model';

/*
 * La placa corta bajo tu personaje en cada momento de la rutina. Él enseña en
 * el escenario (explica, muestra una vez y lo hace contigo); aquí queda solo
 * en qué paso van, el nombre del ejercicio en grande, lo que cuenta de verdad
 * (en su anillo) y «Cómo se hace» para leerlo con calma. Lo que cuenta la
 * cámara (naranja) y el ritmo de guía (gris, con su nombre) nunca se confunden.
 * `compact` (con la cámara a la derecha, el celular lejos): sin frases de
 * apoyo, y lo que llevas en números grandes que se leen a unos pasos.
 */

export type SpeechStatus = 'idle' | 'pending' | 'completed' | 'interrupted';

/**
 * Antes de practicar: te explico, primero mira y ahora tú. Con el globo de tu personaje a la vista,
 * él dice en qué momento estamos y la placa queda corta: el nombre y cómo se hace. Compacto (con la
 * cámara, sin globo), la etiqueta del momento y cuántas van.
 */
export function ExplainPanel({ ex, kind, speech, company = false, compact = false }: { ex: Exercise; kind: 'listo' | 'demostracion' | 'preparado'; speech: SpeechStatus; company?: boolean; compact?: boolean }) {
  const explaining = kind === 'listo' && (speech === 'pending' || speech === 'idle');
  const sub = explainLine(ex, kind, compact);
  return (
    <Placa key={ex.title}>
      {compact ? (
        explaining ? <PhaseTag label="Te explico" icon="escuchar" pulse /> : kind === 'demostracion' ? <PhaseTag label="Primero mira" icon="ojo" pulse /> : kind === 'preparado' ? <PhaseTag label="Ahora tú" icon="mano" /> : null
      ) : null}
      <Text style={letraValle.grande} accessibilityRole="header">
        {ex.title}
      </Text>
      {sub ? (
        <Text style={styles.sub} accessibilityLiveRegion="polite">
          {sub}
        </Text>
      ) : null}
      {company ? <Company /> : null}
      <View style={styles.how}>
        <Text style={letraValle.fuerte}>{ex.how}</Text>
        <Text style={letraValle.suave}>{ex.tip}</Text>
      </View>
    </Placa>
  );
}

/** Cuántas van: las series de una rueda y, compacto, también las veces del ejercicio. */
function explainLine(ex: Exercise, kind: 'listo' | 'demostracion' | 'preparado', compact: boolean): string | null {
  if (kind === 'listo') return ex.serie ? `Son ${ex.serie.of} series de ${ex.reps} ${ex.unit}.` : compact ? `Vamos a hacer ${ex.reps} ${ex.unit}.` : null;
  if (kind === 'preparado' && ex.serie && ex.serie.n > 1) return `Serie ${ex.serie.n} de ${ex.serie.of}: ${ex.reps} ${ex.unit}.`;
  return null;
}

/**
 * Haciéndolo o en pausa: lo que contó la cámara o, sin ella, el ritmo de guía. Haciéndolo, junto al
 * contador van el nombre y cómo se hace, para seguirlo sin volver a preguntar.
 */
export function PracticePanel({
  ex,
  next,
  resume,
  reps,
  guidedReps,
  counting,
  active,
  compact = false,
}: {
  ex: Exercise;
  next: Exercise | undefined;
  /** En pausa: a qué paso vuelve al seguir. Sin él, se está haciendo. */
  resume: ExercisePhase | 'descanso' | null;
  reps: number;
  guidedReps: number;
  /** La cámara cuenta este ejercicio (también en su pausa). */
  counting: boolean;
  active: boolean;
  compact?: boolean;
}) {
  const title = resume === 'descanso' && next ? next.title : ex.title;
  const count = counting ? <RepCount reps={reps} target={ex.reps} unit={ex.unit} big={compact} /> : <GuideCount n={guidedReps} target={ex.reps} big={compact} />;
  if (compact && !resume) {
    // Haciéndolo con la cámara: el título y lo que llevas, grande, para verlo desde lejos.
    return (
      <Placa key={title} fila>
        <Text style={[letraValle.grande, styles.main]} accessibilityRole="header">
          {ex.serie ? `${title} · ${ex.serie.n}/${ex.serie.of}` : title}
        </Text>
        {count}
      </Placa>
    );
  }
  if (!resume)
    return (
      <Placa key={title} fila>
        {count}
        <View style={styles.main}>
          <Text style={letraValle.titulo} accessibilityRole="header">
            {title}
          </Text>
          {ex.serie ? (
            <Text style={styles.sub} accessibilityLiveRegion="polite">
              Serie {ex.serie.n} de {ex.serie.of}
            </Text>
          ) : null}
          <Text style={letraValle.fuerte}>{ex.how}</Text>
        </View>
      </Placa>
    );
  return (
    <Placa key={title}>
      <View style={styles.row}>
        <BreathGuide active={active} size={96} />
        <View style={styles.main}>
          <PhaseTag label="En pausa" icon="corazon" />
          <Text style={letraValle.titulo} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.sub} accessibilityLiveRegion="polite">
            {pauseLine(resume, ex, reps, guidedReps, counting)}
          </Text>
        </View>
      </View>
      <HowTo how={ex.how} tip={ex.tip} />
    </Placa>
  );
}

function pauseLine(resume: ExercisePhase | 'descanso', ex: Exercise, reps: number, guidedReps: number, counting: boolean): string {
  if (resume === 'ejercicio') return counting ? `Vas ${reps} de ${ex.reps} ${ex.unit}.` : `Ritmo de guía: ${guidedReps} de ${ex.reps}.`;
  if (resume === 'listo') return 'Al seguir, te lo explico.';
  if (resume === 'demostracion') return 'Al seguir, te lo muestro.';
  if (resume === 'preparado') return 'Al seguir, te toca a ti.';
  if (resume === 'comprobacion') return 'Al seguir, me cuentas si lo hiciste.';
  return ex.serie && ex.serie.n < ex.serie.of ? 'Al seguir, pasamos a la serie siguiente.' : 'Al seguir, pasamos a este ejercicio.';
}

/** Terminó el ritmo de guía: solo tu respuesta cuenta el ejercicio. */
export function CheckPanel({ ex }: { ex: Exercise }) {
  return (
    <Placa fila>
      <View style={styles.medal}>
        <Icon name="mano" size={40} color={VALLE.hondo} />
      </View>
      <View style={styles.main}>
        <Text style={letraValle.grande} accessibilityRole="header" accessibilityLiveRegion="polite">
          ¿Lo hiciste?
        </Text>
        <Text style={styles.sub}>
          Terminó el ritmo de guía de <Text style={styles.strong}>{ex.title}</Text>.
        </Text>
      </View>
    </Placa>
  );
}

/** En qué paso estamos, sobre el nombre; late despacio mientras tu personaje explica o muestra. */
function PhaseTag({ label, icon, pulse = false }: { label: string; icon: IconName; pulse?: boolean }) {
  const reduce = useReducedMotion();
  const k = useSharedValue(1);
  useEffect(() => {
    if (!pulse || reduce) return;
    k.value = withRepeat(withSequence(withTiming(1.06, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
    return () => cancelAnimation(k);
  }, [k, pulse, reduce]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }));
  return (
    <Animated.View style={[styles.tagWrap, style]} accessibilityLiveRegion="polite">
      <Rotulo texto={label} icono={<Icon name={icon} size={22} color={VALLE.hondo} />} />
    </Animated.View>
  );
}

/** «Cómo se hace»: cerrado no ocupa más que una línea; abierto, la explicación y el consejo. */
function HowTo({ how, tip }: { how: string; tip: string }) {
  const [open, setOpen] = useState(false);
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 2, achicar: 0.97 });
  return (
    <View style={styles.howTo}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cómo se hace"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? 'Cierra la explicación' : 'Abre la explicación del ejercicio'}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          alTocar();
          setOpen((v) => !v);
        }}
      >
        <Animated.View style={[styles.howHead, estilo]}>
          <Icon name="info" size={26} color={VALLE.hondo} />
          <Text style={styles.howLabel}>Cómo se hace</Text>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon name="derecha" size={22} color={VALLE.hondo} />
          </View>
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(200)} style={styles.howBody}>
          <Text style={letraValle.fuerte}>{how}</Text>
          <Text style={letraValle.suave}>{tip}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Descanso entre ejercicios (o entre series): respiración guiada dentro del
 * anillo que se vacía, cuenta regresiva y lo que sigue. Solo corre (y solo
 * pasa al siguiente) cuando nadie está hablando ni conversando.
 */
export function RestPanel({ next, seconds, active, onDone, company = false }: { next: Exercise; seconds: number; active: boolean; onDone: () => void; company?: boolean }) {
  const [left, setLeft] = useState(seconds);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(id);
  }, [active]);
  useEffect(() => {
    if (left === 0 && active) done();
  }, [left, active]);

  return (
    <Placa>
      <View style={styles.row}>
        <Anillo valor={seconds > 0 ? left / seconds : 0} tinte={VALLE.color} pista={VALLE.suave} tam={124} grosor={10} etiqueta="Respira despacio: toma aire en cuatro segundos y bótalo en cuatro.">
          <BreathGuide active={active} size={96} />
        </Anillo>
        <View style={styles.main}>
          <Text style={letraValle.titulo} accessibilityRole="header">
            ¡Muy bien! Descansa
          </Text>
          <Text style={styles.left} accessibilityLabel={`Quedan ${left} segundos de descanso`}>
            {left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${left} s`}
          </Text>
        </View>
      </View>
      <View style={styles.next}>
        <Text style={styles.sub}>
          <Text style={letraValle.kicker}>LO QUE SIGUE </Text>
          <Text style={styles.nextTitle}>{next.title}</Text>
          {next.serie && next.serie.n > 1 ? ` · serie ${next.serie.n} de ${next.serie.of}` : ''}
        </Text>
        <Text style={letraValle.suave}>{postureTip(next)}</Text>
      </View>
      {company ? <Company /> : null}
    </Placa>
  );
}

/** Tu rueda tiene «+» (riesgo de caídas): lo que no es sentado, con alguien cerca. */
function Company() {
  return (
    <View style={styles.company}>
      <Icon name="personas" size={26} color={VALLE.hondo} />
      <Text style={styles.companyText}>Hazlo con alguien cerca.</Text>
    </View>
  );
}

/** Cómo prepararse para lo que sigue: sentado, agarrado de la silla o de pie. */
function postureTip(next: Exercise): string {
  const posture = postureOf(next.move);
  if (posture === 'chair') return 'Ponte de pie al lado de la silla y agárrate del respaldo.';
  if (posture === 'seated') return 'Siéntate derecho en la silla.';
  return sceneFor(next) === 'camino' ? 'Ponte de pie en un lugar despejado, con algo firme cerca.' : 'Ponte de pie delante de la silla, con las manos en una mesa firme.';
}

/**
 * Final: cuántos ejercicios hiciste. La celebración y la energía vienen
 * después. `note`: lo que tu personaje dijo y no cupo en su globo (en una
 * rueda, cuánto caminar).
 */
export function FinishPanel({ done, total, note }: { done: number; total: number; note?: string }) {
  return (
    <Placa vivo="polite" style={styles.finish}>
      <Animated.View entering={ZoomIn.springify().damping(11)} style={styles.trophy}>
        <Icon name="check" size={44} color="#FFFFFF" />
      </Animated.View>
      <Text style={[letraValle.grande, styles.center]}>¡Terminaste tu rutina!</Text>
      <Text style={[letraValle.cuerpo, styles.center]}>
        Hiciste {done} de {total} ejercicios. ¡Muy bien!
      </Text>
      {note ? <Text style={[letraValle.suave, styles.center]}>{note}</Text> : null}
    </Placa>
  );
}

const styles = StyleSheet.create({
  // El texto cede su lugar y, con letra grande, baja a la línea siguiente.
  main: { flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, gap: 4 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  sub: { fontFamily: fuente.texto, fontSize: 18, lineHeight: 24, color: color.tinta2 },
  strong: { fontFamily: fuente.fuerte, color: color.tinta },
  how: { gap: 6, paddingTop: 2 },
  tagWrap: { alignSelf: 'flex-start' },
  medal: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.suave },
  howTo: { gap: 8 },
  howHead: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    minHeight: medida.toque,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: medida.pildora,
    backgroundColor: VALLE.suave,
  },
  howLabel: { fontFamily: fuente.titulo, fontSize: 19, lineHeight: 23, color: VALLE.hondo },
  howBody: { gap: 6 },
  left: { fontFamily: fuente.titulo, fontSize: 40, lineHeight: 46, color: VALLE.hondo, fontVariant: ['tabular-nums'] },
  next: { gap: 4, padding: 14, borderRadius: 20, backgroundColor: VALLE.suave },
  nextTitle: { fontFamily: fuente.titulo, color: color.tinta },
  company: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: medida.pildora, backgroundColor: VALLE.suave },
  companyText: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 22, color: VALLE.hondo },
  finish: { alignItems: 'center' },
  trophy: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.fuerte, borderBottomWidth: 6, borderBottomColor: VALLE.canto },
});
