import { medicineDoses, type Reminder, type TodayResponse } from '@mundoazul/shared';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useAddReminder, useDeleteReminder, useReminders, useToday } from '../../../api/game';
import { prefersReducedMotion, success } from '../../../lib/feedback';
import { limaHour } from '../../../lib/lima-time';
import { useVoiceCommands, type VoiceCommand } from '../../../lib/voice';
import { colors, fonts, radius, shadow, space, type } from '../../../theme';
import { Boton, Enlace, PieAcciones } from '../../../ui/adn';
import { Celebration } from '../../../ui/Celebration';
import { Icon } from '../../../ui/icons';
import { BigButton, Card, Notice } from '../../../ui/kit';
import { TextField } from '../../../ui/TextField';
import type { ActivityProps } from '../types';
import { ArteTiempo } from './arte';
import {
  BotonBorrar,
  Casilla,
  Chip,
  Chips,
  ConPie,
  Confirmar,
  enumerar,
  horaCorta,
  horaDicha,
  minutosDe,
  OtraHora,
  parteDelDia,
  Rejilla,
  TIEMPO,
  useTeclado,
} from './comun';

/*
 * Mis medicinas (Torre del Tiempo): las tomas de hoy en una línea de tiempo
 * (mañana, tarde y noche) con un botón grande "Ya la tomé". Cada confirmación
 * es una actividad completada: el contenedor la registra con la toma y la API
 * no cuenta dos veces la misma.
 *
 * Solo se anota lo que la persona ya sabe (el nombre como dice en la caja, las
 * horas y una nota): nunca se sugieren medicinas ni dosis.
 * Referencias: OMS, "Adherence to long-term therapies: evidence for action"
 * (2003), sobre recordatorios y rutinas; W3C WAI, "Older Users and Web
 * Accessibility" (texto grande, botones amplios, alto contraste).
 */

type Dosis = TodayResponse['doses'][number];
type Medicina = Extract<Reminder, { kind: 'medicina' }>;
type Modo = 'hoy' | 'nueva' | 'lista';

const HORAS = ['06:00', '08:00', '12:00', '14:00', '18:00', '20:00', '22:00'];
/** Anotar una medicina va de a una pregunta: el nombre, la hora y una nota. */
const PREGUNTAS = 3;
const NOTAS = ['Con comida', 'En ayunas', 'Antes de dormir'];
const PARTES = [
  { id: 'manana', titulo: 'Mañana' },
  { id: 'tarde', titulo: 'Tarde' },
  { id: 'noche', titulo: 'Noche' },
] as const;

export default function Medicinas({ onComplete, say, mostrar, plegar }: ActivityProps) {
  const today = useToday();
  const reminders = useReminders();
  const [modo, setModo] = useState<Modo>('hoy');
  const [tomadas, setTomadas] = useState<string[]>([]);
  const [burst, setBurst] = useState(0);
  const enviada = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const meds = useMemo(() => (reminders.data ?? []).filter((r): r is Medicina => r.kind === 'medicina'), [reminders.data]);
  // Las tomas vienen de /today (con lo que ya confirmó); si no llegó, se arman con la agenda.
  const dosis = useMemo<Dosis[]>(() => {
    const base = today.data?.doses ?? medicineDoses(meds).map((d) => ({ ...d, taken: false }));
    return base.map((d) => ({ ...d, taken: d.taken || tomadas.includes(d.id) }));
  }, [today.data, meds, tomadas]);

  const ahora = Math.round(limaHour() * 60);
  // La toma pendiente más cercana a esta hora.
  const actual = dosis
    .filter((d) => !d.taken)
    .reduce<Dosis | null>((mejor, d) => (!mejor || Math.abs(minutosDe(d.time) - ahora) < Math.abs(minutosDe(mejor.time) - ahora) ? d : mejor), null);

  const tomar = (d: Dosis) => {
    if (enviada.current || d.taken) return;
    enviada.current = true;
    setTomadas((v) => [...v, d.id]);
    success();
    setBurst((b) => b + 1);
    const quedan = dosis.filter((x) => !x.taken && x.id !== d.id).length;
    say(
      quedan === 0
        ? `¡Muy bien! Anoté tu ${d.title}. Ya tomaste todas tus medicinas de hoy.`
        : `¡Muy bien! Anoté tu ${d.title} de las ${horaDicha(d.time)}.`,
    );
    // Primero se ve la animación; después el contenedor registra y celebra.
    timer.current = setTimeout(() => onComplete({ data: { dose: d.id } }), prefersReducedMotion() ? 500 : 1500);
  };

  const voz = useRef({ tomar: () => {}, anotar: () => {} });
  voz.current = {
    tomar: () => (actual ? tomar(actual) : say('No tienes tomas pendientes por ahora.')),
    anotar: () => setModo('nueva'),
  };
  useVoiceCommands(
    useMemo<VoiceCommand[]>(
      () => [
        { phrases: ['ya la tomé', 'la tomé', 'ya tomé', 'ya me la tomé'], label: 'Ya la tomé', run: () => voz.current.tomar() },
        { phrases: ['anotar medicina', 'anotar una medicina', 'nueva medicina'], label: 'Anotar una medicina', run: () => voz.current.anotar() },
      ],
      [],
    ),
    modo === 'hoy',
  );

  // Al anotar, el globo queda en una frase corta (la voz ya dijo la bienvenida completa).
  useEffect(() => {
    if (modo === 'nueva') mostrar?.('Anota tus medicinas y su hora.');
  }, [modo, mostrar]);

  if (modo === 'nueva') {
    return (
      <NuevaMedicina
        plegar={plegar}
        onCancelar={() => setModo('hoy')}
        onGuardada={(titulo, horas) => {
          setModo('hoy');
          say(`Listo, anoté tu ${titulo}. Tus tomas: ${enumerar(horas.map(horaDicha))}.`);
        }}
      />
    );
  }
  if (modo === 'lista') return <ListaMedicinas meds={meds} onVolver={() => setModo('hoy')} onNueva={() => setModo('nueva')} />;

  if (reminders.isPending && today.isPending) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" color={TIEMPO.color} />
        <Text style={type.bodyMuted}>Buscando tus medicinas…</Text>
      </View>
    );
  }

  if (reminders.isError && today.isError) {
    return (
      <View style={[styles.centro, { gap: space.md }]}>
        <Notice text="No pudimos traer tus medicinas. Revisa tu conexión a internet." />
        <BigButton
          label="Intentar otra vez"
          icon="deshacer"
          onPress={() => {
            void reminders.refetch();
            void today.refetch();
          }}
        />
      </View>
    );
  }

  if (dosis.length === 0) {
    return (
      <ConPie pie={<PieAcciones principal={{ texto: 'Anotar una medicina', icono: 'mas', onPress: () => setModo('nueva') }} />}>
        <View style={styles.vacio}>
          <Flotando>
            <ArteTiempo id="medicina" size={128} />
          </Flotando>
          <Text style={[type.title, styles.centrado]} accessibilityRole="header">
            Aún no tienes medicinas anotadas
          </Text>
          <Text style={[type.body, styles.centrado]}>Aquí verás tus tomas del día.</Text>
        </View>
      </ConPie>
    );
  }

  const hechas = dosis.filter((d) => d.taken).length;
  const notaDe = (d: Dosis) => meds.find((m) => d.id.startsWith(`${m.id}@`))?.notes;

  return (
    <View style={{ flex: 1 }}>
      <ConPie>
        <Card order={0}>
          <Text style={type.kicker}>HOY</Text>
          <Text style={type.title} accessibilityLiveRegion="polite">
            {hechas === dosis.length ? '¡Todas tus tomas listas!' : `${hechas} de ${dosis.length} ${dosis.length === 1 ? 'toma' : 'tomas'}`}
          </Text>
          <View style={styles.barra} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {dosis.map((d) => (
              <View key={d.id} style={styles.segmento}>
                {d.taken ? <Animated.View entering={FadeIn.duration(400)} style={styles.segmentoOk} /> : null}
              </View>
            ))}
          </View>
        </Card>

        {PARTES.map((p, pi) => {
          const lista = dosis.filter((d) => parteDelDia(d.time) === p.id);
          if (lista.length === 0) return null;
          return (
            <Animated.View key={p.id} entering={FadeIn.delay(120 + pi * 90).duration(300)} style={{ gap: space.sm }}>
              <View style={styles.parteTop}>
                <ArteTiempo id={p.id} size={46} />
                <Text style={type.title} accessibilityRole="header">
                  {p.titulo}
                </Text>
              </View>
              {lista.map((d, i) => (
                <Toma
                  key={d.id}
                  d={d}
                  nota={notaDe(d)}
                  actual={actual?.id === d.id}
                  ahora={ahora}
                  recien={tomadas.includes(d.id)}
                  ultima={i === lista.length - 1}
                  bloqueada={enviada.current}
                  onTomar={() => tomar(d)}
                />
              ))}
            </Animated.View>
          );
        })}

        <View style={{ gap: 4, marginTop: space.sm }}>
          <Boton texto="Anotar otra medicina" icono="mas" variante="suave" onPress={() => setModo('nueva')} />
          <Enlace texto="Ver o borrar mis medicinas" onPress={() => setModo('lista')} />
        </View>
        <Text style={[type.bodyMuted, styles.centrado]}>Toma tus medicinas como te indicó tu médico.</Text>
      </ConPie>
      <Celebration burst={burst} />
    </View>
  );
}

/* ---------- Una toma en la línea de tiempo ---------- */

function Toma({
  d,
  nota,
  actual,
  ahora,
  recien,
  ultima,
  bloqueada,
  onTomar,
}: {
  d: Dosis;
  nota?: string;
  actual: boolean;
  ahora: number;
  recien: boolean;
  ultima: boolean;
  bloqueada: boolean;
  onTomar: () => void;
}) {
  const diff = minutosDe(d.time) - ahora;
  const etiqueta = d.taken ? null : actual && Math.abs(diff) <= 60 ? 'Te toca ahora' : actual && diff > 0 ? 'La próxima' : diff < -60 ? 'Pendiente' : null;
  const resaltada = actual && !d.taken;
  return (
    <Animated.View layout={LinearTransition.springify().damping(18)} style={styles.tomaFila}>
      <View style={styles.riel} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.nodo, resaltada && styles.nodoActual, d.taken && styles.nodoOk]}>
          {d.taken ? <Icon name="check" size={16} color={colors.paper} fill="transparent" /> : null}
        </View>
        {ultima ? null : <View style={styles.linea} />}
      </View>
      <View style={[styles.toma, shadow.soft, resaltada && styles.tomaActual, d.taken && styles.tomaOk]}>
        <View style={styles.tomaTop}>
          <Text style={styles.tomaHora}>{horaDicha(d.time)}</Text>
          {etiqueta ? (
            <View style={[styles.pill, etiqueta === 'Te toca ahora' && styles.pillAhora]}>
              <Text style={[styles.pillText, etiqueta === 'Te toca ahora' && { color: colors.paper }]}>{etiqueta}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.tomaNombre}>{d.title}</Text>
        {nota ? <Text style={type.bodyMuted}>{nota}</Text> : null}
        {d.taken ? (
          <Tomada recien={recien} />
        ) : (
          <BigButton label="Ya la tomé" icon="check" disabled={bloqueada} hint={`Confirma que tomaste ${d.title}`} onPress={onTomar} />
        )}
      </View>
    </Animated.View>
  );
}

/** Marca de "tomada": un check que salta con una onda verde. */
function Tomada({ recien }: { recien: boolean }) {
  const onda = useSharedValue(0);
  useEffect(() => {
    if (recien && !prefersReducedMotion()) onda.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [onda, recien]);
  const ondaStyle = useAnimatedStyle(() => ({
    opacity: onda.value === 0 ? 0 : 0.6 * (1 - onda.value),
    transform: [{ scale: 0.6 + onda.value * 2 }],
  }));
  return (
    <View style={styles.tomada} accessible accessibilityLabel="Ya la tomaste">
      <View style={styles.checkCaja}>
        <Animated.View style={[styles.onda, ondaStyle]} />
        <Animated.View entering={recien ? ZoomIn.springify().damping(9).stiffness(170) : undefined} style={styles.check}>
          <Icon name="check" size={30} color={colors.paper} fill="transparent" />
        </Animated.View>
      </View>
      <Animated.Text entering={recien ? FadeIn.delay(180) : undefined} style={styles.tomadaText}>
        {recien ? '¡Tomada!' : 'Ya la tomaste'}
      </Animated.Text>
    </View>
  );
}

/** Sube y baja despacito (quieto con "movimiento reducido"). */
function Flotando({ children }: { children: ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    y.value = withRepeat(withSequence(withTiming(-8, { duration: 1400, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) })), -1);
  }, [y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/* ---------- Anotar una medicina ---------- */

function NuevaMedicina({
  plegar,
  onGuardada,
  onCancelar,
}: {
  plegar?: ((plegado: boolean) => void) | undefined;
  onGuardada: (titulo: string, horas: string[]) => void;
  onCancelar: () => void;
}) {
  const add = useAddReminder();
  const teclado = useTeclado();
  const { fontScale } = useWindowDimensions();
  // Solo cambia qué pregunta se ve; lo que se valida y se guarda es lo mismo.
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState('');
  const [horas, setHoras] = useState<string[]>([]);
  const [otra, setOtra] = useState(false);
  const [nota, setNota] = useState<string | null>(null);
  const [notaLibre, setNotaLibre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  // «¿Alguna nota?» necesita toda la tarjeta: en esa pregunta se pliegan la escena y el globo, y
  // vuelven al pasar a otra pregunta, al guardar o al cancelar.
  useEffect(() => {
    plegar?.(paso === PREGUNTAS - 1);
  }, [paso, plegar]);
  useEffect(() => () => plegar?.(false), [plegar]);

  // «Otra hora» abre su selector debajo de las casillas: se baja hasta él para que se vea.
  useEffect(() => {
    if (!otra) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: !prefersReducedMotion() }), 150);
    return () => clearTimeout(t);
  }, [otra]);

  const alternar = (h: string) => {
    setError(null);
    if (horas.includes(h)) return setHoras(horas.filter((x) => x !== h));
    if (horas.length >= 6) return setError('Puedes anotar hasta 6 horas por medicina.');
    setHoras([...horas, h].sort());
  };

  const irA = (n: number) => {
    Keyboard.dismiss();
    setOtra(false);
    setPaso(Math.max(0, Math.min(PREGUNTAS - 1, n)));
  };

  const siguiente = () => {
    if (paso === 0 && !nombre.trim()) return setError('Escribe el nombre de tu medicina.');
    if (paso === 1 && horas.length === 0) return setError('Elige al menos una hora.');
    setError(null);
    irA(paso + 1);
  };

  const atras = () => {
    setError(null);
    irA(paso - 1);
  };

  const guardar = async () => {
    const titulo = nombre.trim();
    // Si falta algo, vuelve a la pregunta que lo pide.
    if (!titulo) {
      irA(0);
      return setError('Escribe el nombre de tu medicina.');
    }
    if (horas.length === 0) {
      irA(1);
      return setError('Elige al menos una hora.');
    }
    const notes = [nota, notaLibre.trim()].filter(Boolean).join('. ').slice(0, 120);
    setError(null);
    try {
      await add.mutateAsync({ kind: 'medicina', title: titulo.slice(0, 60), times: horas, ...(notes ? { notes } : {}) });
      success();
      onGuardada(titulo, horas);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardarla. Intenta otra vez.');
    }
  };

  useVoiceCommands([
    { phrases: ['guardar medicina'], label: 'Guardar medicina', run: () => { if (!add.isPending) void guardar(); } },
    { phrases: ['siguiente'], label: 'Siguiente', run: () => { if (paso < PREGUNTAS - 1) siguiente(); } },
    { phrases: ['atrás', 'pregunta anterior'], label: 'Atrás', run: () => { if (paso > 0 && !add.isPending) atras(); } },
    { phrases: ['cancelar'], label: 'Cancelar', run: () => { if (!add.isPending) onCancelar(); } },
    // Las horas se eligen de voz cuando están a la vista.
    ...(paso === 1
      ? [
          ...HORAS.map((h) => ({ phrases: [`elegir ${horaDicha(h)}`], label: horaDicha(h), run: () => alternar(h) })),
          { phrases: ['otra hora'], label: 'Otra hora', run: () => setOtra(true) },
        ]
      : []),
  ]);

  const extras = horas.filter((h) => !HORAS.includes(h));
  const ultima = paso === PREGUNTAS - 1;

  // La primera pregunta: «Siguiente» ancha y «Cancelar» angosta. Desde la segunda, la acción va
  // sola (así «Guardar medicina» se lee entera) y «Atrás» y «Cancelar» como enlaces debajo. Se
  // pliegan mientras se escribe, para que la pregunta y su botón queden a la vista, y mientras
  // está abierto «Otra hora», que trae su propio «Cancelar».
  const pie = (
    <>
      {error ? <Notice text={error} /> : null}
      {paso === 0 ? (
        <PieAcciones principal={{ texto: 'Siguiente', icono: 'derecha', onPress: siguiente }} secundaria={{ texto: 'Cancelar', onPress: onCancelar }} />
      ) : (
        <PieAcciones
          principal={
            ultima
              ? { texto: 'Guardar medicina', icono: 'check', cargando: add.isPending, onPress: () => void guardar() }
              : { texto: 'Siguiente', icono: 'derecha', onPress: siguiente }
          }
        />
      )}
      {paso > 0 && !teclado && !otra ? (
        <View style={styles.enlaces}>
          <Enlace texto="Atrás" etiqueta="Volver a la pregunta anterior" desactivado={add.isPending} onPress={atras} />
          <Enlace texto="Cancelar" desactivado={add.isPending} onPress={onCancelar} />
        </View>
      ) : null}
    </>
  );

  return (
    <ConPie pie={pie} scrollRef={scroll}>
      <Animated.View key={paso} entering={FadeIn.duration(220)} style={styles.pregunta}>
        {teclado ? null : <Text style={type.label}>{`Pregunta ${paso + 1} de ${PREGUNTAS}`}</Text>}

        {paso === 0 ? (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿Cómo se llama tu medicina?
            </Text>
            <TextField
              id="medicina-nombre"
              label="Como dice en la caja"
              value={nombre}
              onChangeText={(t) => {
                setNombre(t);
                setError(null);
              }}
              placeholder="Escribe el nombre"
              maxLength={60}
              autoCapitalize="sentences"
              returnKeyType="done"
            />
            {teclado ? null : (
              <Text
                style={styles.indicacion}
                numberOfLines={fontScale >= 1.3 ? undefined : 1}
                adjustsFontSizeToFit={fontScale < 1.3}
                minimumFontScale={0.85}
              >
                Anótala como te la indicó tu médico.
              </Text>
            )}
          </>
        ) : paso === 1 ? (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿A qué hora la tomas?
            </Text>
            <Text style={type.bodyMuted}>Puedes elegir varias horas.</Text>
            <Rejilla>
              {[...HORAS, ...extras].map((h) => {
                const c = horaCorta(h);
                return <Casilla key={h} label={c.hora} sub={c.parte} a11y={horaDicha(h)} on={horas.includes(h)} onPress={() => alternar(h)} />;
              })}
              {otra ? null : <Casilla key="otra" label="Otra hora" on={false} onPress={() => setOtra(true)} />}
            </Rejilla>
            {otra ? (
              <OtraHora
                onCancelar={() => setOtra(false)}
                onListo={(t) => {
                  setOtra(false);
                  if (!horas.includes(t)) alternar(t);
                }}
              />
            ) : null}
            {horas.length > 0 ? (
              <Animated.Text entering={FadeIn} style={type.label} accessibilityLiveRegion="polite">
                Tus tomas: {enumerar(horas.map(horaDicha))}.
              </Animated.Text>
            ) : null}
          </>
        ) : (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿Alguna nota?
            </Text>
            <Text style={type.bodyMuted}>Si quieres, anota cómo te dijeron que la tomes.</Text>
            <Chips>
              {NOTAS.map((n) => (
                <Chip key={n} label={n} on={nota === n} onPress={() => setNota((v) => (v === n ? null : n))} />
              ))}
            </Chips>
            <TextField id="medicina-nota" label="Otra nota (si quieres)" value={notaLibre} onChangeText={setNotaLibre} placeholder="Escribe tu nota" maxLength={80} />
          </>
        )}
      </Animated.View>
    </ConPie>
  );
}

/* ---------- Ver y borrar ---------- */

function ListaMedicinas({ meds, onVolver, onNueva }: { meds: Medicina[]; onVolver: () => void; onNueva: () => void }) {
  const del = useDeleteReminder();
  const [borrando, setBorrando] = useState<string | null>(null);

  return (
    <ConPie pie={<PieAcciones principal={{ texto: 'Volver a mis tomas', icono: 'atras', onPress: onVolver }} enlace={{ texto: 'Anotar otra medicina', onPress: onNueva }} />}>
      <Text style={type.title} accessibilityRole="header">
        Mis medicinas
      </Text>
      {meds.length === 0 ? <Text style={type.body}>No tienes medicinas anotadas.</Text> : null}
      {meds.map((m, i) => (
        <Animated.View key={m.id} layout={LinearTransition.springify().damping(18)} exiting={FadeOut.duration(200)}>
          <Card order={i}>
            <View style={styles.medTop}>
              <ArteTiempo id="medicina" size={46} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.tomaNombre}>{m.title}</Text>
                <Text style={type.body}>{enumerar(m.times.map(horaDicha))}</Text>
                {m.notes ? <Text style={type.bodyMuted}>{m.notes}</Text> : null}
              </View>
            </View>
            {borrando === m.id ? (
              <Confirmar
                pregunta={`¿Borrar ${m.title}? Ya no aparecerá en tus tomas.`}
                cargando={del.isPending}
                onNo={() => setBorrando(null)}
                onSi={() => del.mutate(m.id, { onSuccess: () => setBorrando(null) })}
              />
            ) : (
              <View style={{ alignItems: 'flex-end' }}>
                <BotonBorrar label={`Borrar ${m.title}`} onPress={() => setBorrando(m.id)} />
              </View>
            )}
          </Card>
        </Animated.View>
      ))}
      {del.isError ? <Notice text="No pudimos borrarla. Intenta otra vez." /> : null}
    </ConPie>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  centrado: { textAlign: 'center' },
  // Sin medicinas: el dibujo y el mensaje al centro del espacio libre.
  vacio: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingVertical: space.lg },
  pregunta: { gap: space.sm },
  indicacion: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink, textAlign: 'center', marginTop: space.lg },
  // Pegados al botón, como el enlace de PieAcciones.
  enlaces: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.lg, marginTop: -6 },
  barra: { flexDirection: 'row', gap: 6, marginTop: 4 },
  segmento: { flex: 1, height: 14, borderRadius: 7, backgroundColor: colors.line, overflow: 'hidden' },
  segmentoOk: { flex: 1, backgroundColor: '#2E9E5B' },
  parteTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  tomaFila: { flexDirection: 'row', gap: space.sm },
  riel: { width: 28, alignItems: 'center' },
  nodo: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginTop: 22,
    borderWidth: 3,
    borderColor: TIEMPO.borde,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodoActual: { borderColor: TIEMPO.color, borderWidth: 5 },
  nodoOk: { borderColor: '#2E9E5B', backgroundColor: '#2E9E5B' },
  linea: { flex: 1, width: 4, borderRadius: 2, backgroundColor: TIEMPO.borde, marginTop: 4, marginBottom: -space.sm - 22 },
  // ADN: cada toma es un compartimento del pastillero, con su canto de abajo.
  toma: { flex: 1, gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.paper, borderWidth: 2, borderBottomWidth: 6, borderColor: TIEMPO.suave, borderBottomColor: TIEMPO.borde },
  tomaActual: { borderColor: TIEMPO.color, borderBottomColor: TIEMPO.hondo, backgroundColor: '#F7F8FF' },
  tomaOk: { backgroundColor: colors.okSoft, borderColor: '#BFE3CC', borderBottomColor: '#7CC79A' },
  tomaTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  tomaHora: { fontFamily: fonts.display, fontSize: 19, lineHeight: 24, color: TIEMPO.hondo },
  tomaNombre: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: colors.ink },
  pill: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: TIEMPO.suave },
  pillAhora: { backgroundColor: TIEMPO.hondo },
  pillText: { fontFamily: fonts.display, fontSize: 17, color: TIEMPO.hondo },
  tomada: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56 },
  checkCaja: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  onda: { position: 'absolute', width: 52, height: 52, borderRadius: 26, backgroundColor: '#2E9E5B' },
  check: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#2E9E5B', alignItems: 'center', justifyContent: 'center' },
  tomadaText: { fontFamily: fonts.display, fontSize: 21, color: colors.ok },
  medTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
});
