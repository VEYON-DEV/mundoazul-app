import { type AvatarConfig, DEFAULT_AVATAR, type Reminder, reminderNotices, reminderSchedule } from '@mundoazul/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useAddReminder, useDeleteReminder, useReminders } from '../../../api/game';
import { useMe } from '../../../api/queries';
import { prefersReducedMotion, success } from '../../../lib/feedback';
import { useVoiceCommands, type VoiceCommand } from '../../../lib/voice';
import { colors, fonts, radius, shadow, space, TOUCH, type } from '../../../theme';
import { AvatarFace } from '../../../ui/AvatarFace';
import { Icon } from '../../../ui/icons';
import { type Accion, Enlace, PieAcciones } from '../../../ui/adn';
import { BigButton, Card, Notice } from '../../../ui/kit';
import { PressableScale } from '../../../ui/motion';
import { TextField } from '../../../ui/TextField';
import type { ActivityProps } from '../types';
import { ArteTiempo, type ArteTiempoId } from './arte';
import { Calendario } from './Calendario';
import {
  BotonBorrar,
  Casilla,
  Chip,
  Chips,
  ConPie,
  Confirmar,
  cuandoDicho,
  DIAS,
  diasHasta,
  EnlacesPaso,
  fechaDicha,
  horaCorta,
  horaDicha,
  hoy,
  MESES,
  Opcion,
  OtraHora,
  proximaVez,
  Rejilla,
  TIEMPO,
  useTeclado,
} from './comun';

/*
 * Mi agenda (Torre del Tiempo): citas y fechas especiales con los avisos
 * progresivos de tu personaje (documento del proyecto, sección 10.7): una cita
 * se anuncia 3 días antes, el día anterior (con lo que hay que llevar) y 2 horas
 * antes; los cumpleaños y aniversarios, el mismo día. La vista previa usa
 * exactamente las reglas de la API (reminderNotices).
 *
 * Calendario propio y grande, sin el selector nativo. Referencias: W3C WAI,
 * "Older Users and Web Accessibility"; Material Design, tamaño mínimo de
 * objetivos táctiles (aquí 64 dp).
 */

type Cita = Extract<Reminder, { kind: 'cita' }>;
type Fecha = Extract<Reminder, { kind: 'fecha' }>;
type Modo = 'lista' | 'cita' | 'fecha';

const TIPOS_CITA: { label: string; arte: ArteTiempoId }[] = [
  { label: 'Control médico', arte: 'estetoscopio' },
  { label: 'Análisis', arte: 'analisis' },
  { label: 'Dentista', arte: 'diente' },
  { label: 'Oftalmólogo', arte: 'ojo' },
  { label: 'Otra', arte: 'calendario' },
];
const HORAS_CITA = ['07:00', '08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00'];
const LLEVAR = [
  { label: 'DNI', nota: 'DNI' },
  { label: 'Análisis', nota: 'análisis' },
  { label: 'Lista de medicinas', nota: 'lista de medicinas' },
  { label: 'Carnet de vacunas', nota: 'carnet de vacunas' },
];
/** Anotar una cita va de a una pregunta: qué cita, qué día, a qué hora y qué llevar. */
const PREGUNTAS_CITA = 4;
/** Una fecha especial: primero el día en el calendario y después qué fecha es. */
const PREGUNTAS_FECHA = 2;
/** Botones del pie de 64 dp (lo mínimo para lo principal): así el calendario entero cabe con su pregunta. */
const ALTO_PIE = 64;
const TIPOS_FECHA = [
  { label: 'Cumpleaños', prefijo: 'Cumpleaños de' },
  { label: 'Aniversario', prefijo: 'Aniversario de' },
  { label: 'Otra fecha', prefijo: '' },
];

/** Lo que dirá tu personaje y cuándo (las mismas reglas que los avisos del celular). */
const avisosDe = (r: Reminder) => reminderSchedule(r).map((s) => ({ cuando: s.label, texto: s.text }));

const esCita = (r: Reminder): r is Cita => r.kind === 'cita';
const esFecha = (r: Reminder): r is Fecha => r.kind === 'fecha';
const arteDeFecha = (f: Fecha): ArteTiempoId => (f.title.toLowerCase().startsWith('cumpleaños') ? 'torta' : 'corazon');

export default function Agenda({ onComplete, say, mostrar, plegar }: ActivityProps) {
  const reminders = useReminders();
  const me = useMe();
  const avatar = me.data?.avatar ?? DEFAULT_AVATAR;
  const [modo, setModo] = useState<Modo>('lista');
  const [anotados, setAnotados] = useState(0);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const terminado = useRef(false);

  const hoyStr = hoy();
  const lista = reminders.data ?? [];
  const citas = lista.filter(esCita).sort((a, b) => `${a.date} ${a.time ?? '99'}`.localeCompare(`${b.date} ${b.time ?? '99'}`));
  const proximas = citas.filter((c) => c.date >= hoyStr);
  const pasadas = citas.filter((c) => c.date < hoyStr).reverse();
  const fechas = lista.filter(esFecha).sort((a, b) => proximaVez(a.date, hoyStr).localeCompare(proximaVez(b.date, hoyStr)));
  const avisosHoy = reminderNotices(lista);

  const mensaje =
    avisosHoy.length > 0
      ? avisosHoy.join(' ')
      : proximas[0]
        ? `Tu próxima cita es "${proximas[0].title}" el ${fechaDicha(proximas[0].date)}${proximas[0].time ? `, a las ${horaDicha(proximas[0].time)}` : ''}.`
        : 'Aquí anotamos tus citas y fechas importantes. Yo te las recuerdo con tiempo.';

  // Los avisos y la próxima cita los dice tu personaje en su burbuja (la del contenedor).
  const hayNovedad = Boolean(reminders.data) && (avisosHoy.length > 0 || proximas.length > 0);
  useEffect(() => {
    if (hayNovedad) say(mensaje);
  }, [hayNovedad, mensaje, say]);

  const terminar = async (cantidad = anotados) => {
    if (terminado.current) return;
    if (cantidad === 0) {
      void say('Primero anota una cita o una fecha especial.');
      return;
    }
    terminado.current = true;
    success();
    const ok = await Promise.resolve(onComplete({ data: { anotados: cantidad } })).catch(() => false);
    if (ok === false) terminado.current = false;
  };

  const guardado = (r: Reminder, cerrar: boolean) => {
    setAnotados((n) => n + 1);
    setNuevo(r.id);
    setModo('lista');
    say(
      r.kind === 'cita'
        ? `Listo, anoté tu cita "${r.title}" para el ${fechaDicha(r.date)}. Te avisaré tres días antes y un día antes.`
        : r.kind === 'fecha'
          ? `Listo, anoté: ${r.title}, el ${fechaDicha(r.date, false)}. Ese día te lo recordaré.`
          : `Listo, anoté: ${r.title}.`,
    );
    if (cerrar) void terminar(anotados + 1);
  };

  const voz = useRef({ cita: () => {}, fecha: () => {}, listo: () => {} });
  voz.current = { cita: () => setModo('cita'), fecha: () => setModo('fecha'), listo: terminar };
  useVoiceCommands(
    useMemo<VoiceCommand[]>(
      () => [
        { phrases: ['anotar cita', 'anotar una cita', 'nueva cita'], label: 'Anotar cita', run: () => voz.current.cita() },
        { phrases: ['anotar cumpleaños', 'fecha especial', 'anotar fecha'], label: 'Anotar fecha especial', run: () => voz.current.fecha() },
        { phrases: ['listo', 'terminar', 'ya terminé'], label: 'Listo', run: () => { void voz.current.listo(); } },
      ],
      [],
    ),
    modo === 'lista',
  );

  // Al anotar, el globo queda en una frase corta (la voz ya dijo la bienvenida completa).
  useEffect(() => {
    if (modo !== 'lista') mostrar?.('Anota tus citas y fechas importantes.');
  }, [modo, mostrar]);

  if (modo === 'cita') return <NuevaCita plegar={plegar} onGuardada={guardado} onCancelar={() => setModo('lista')} />;
  if (modo === 'fecha') return <NuevaFecha plegar={plegar} onGuardada={guardado} onCancelar={() => setModo('lista')} />;

  const vacia = reminders.isSuccess && lista.filter((r) => r.kind !== 'medicina').length === 0;

  return (
    <ConPie
      pie={
        anotados > 0 ? (
          <PieAcciones principal={{ texto: 'Terminar', icono: 'check', pista: 'Guarda el avance de tu agenda', onPress: () => void terminar() }} />
        ) : undefined
      }
    >
      {vacia ? (
        // Sin nada anotado: los dos botones crecen y llenan la tarjeta.
        <View style={styles.vacia}>
          <Text style={[type.label, styles.centrado, { color: colors.ink2 }]}>Todavía no tienes citas ni fechas anotadas.</Text>
          <Anotar grande arte="cita" label="Anotar una cita" order={0} onPress={() => setModo('cita')} />
          <Anotar grande arte="torta" label="Anotar una fecha especial" order={1} onPress={() => setModo('fecha')} />
        </View>
      ) : (
        <View style={styles.anotar}>
          <Anotar arte="cita" label="Anotar una cita" order={0} onPress={() => setModo('cita')} />
          <Anotar arte="torta" label="Anotar una fecha especial" order={1} onPress={() => setModo('fecha')} />
        </View>
      )}

      {reminders.isPending ? <ActivityIndicator size="large" color={TIEMPO.color} /> : null}
      {reminders.isError ? (
        <>
          <Notice text="No pudimos traer tu agenda. Revisa tu conexión a internet." />
          <BigButton label="Intentar otra vez" icon="deshacer" kind="soft" onPress={() => void reminders.refetch()} />
        </>
      ) : null}

      {proximas.length > 0 ? <Titulo texto="Próximas citas" /> : null}
      {proximas.map((c, i) => (
        <Item key={c.id} r={c} avatar={avatar} nuevo={c.id === nuevo} order={i} />
      ))}

      {fechas.length > 0 ? <Titulo texto="Fechas especiales" /> : null}
      {fechas.map((f, i) => (
        <Item key={f.id} r={f} avatar={avatar} nuevo={f.id === nuevo} order={i} />
      ))}

      {pasadas.length > 0 ? <Titulo texto="Citas que ya pasaron" /> : null}
      {pasadas.map((c, i) => (
        <Item key={c.id} r={c} avatar={avatar} nuevo={false} order={i} />
      ))}
    </ConPie>
  );
}

function Titulo({ texto }: { texto: string }) {
  return (
    <Text style={[type.title, { marginTop: space.sm }]} accessibilityRole="header">
      {texto}
    </Text>
  );
}

/** Botón grande con dibujo para empezar a anotar; `grande` cuando la agenda está vacía. */
function Anotar({ arte, label, onPress, order, grande = false }: { arte: ArteTiempoId; label: string; onPress: () => void; order: number; grande?: boolean }) {
  return (
    <Animated.View entering={FadeInDown.delay(order * 80).springify().damping(18)} style={grande ? styles.anotarGrande : { flex: 1 }}>
      <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.anotarBoton, grande && { flexGrow: 1 }, shadow.card]}>
        <ArteTiempo id={arte} size={grande ? 88 : 56} />
        <Text style={[styles.anotarTexto, grande && styles.anotarTextoGrande]}>{label}</Text>
      </PressableScale>
    </Animated.View>
  );
}

/* ---------- Una cita o fecha de la lista ---------- */

function Item({ r, avatar, nuevo, order }: { r: Cita | Fecha; avatar: AvatarConfig; nuevo: boolean; order: number }) {
  const del = useDeleteReminder();
  const [borrar, setBorrar] = useState(false);
  const [verAvisos, setVerAvisos] = useState(nuevo);
  const cita = r.kind === 'cita';
  const cuando = cita ? r.date : proximaVez(r.date);
  const dias = diasHasta(cuando);
  const pasada = dias < 0;

  return (
    <Animated.View layout={LinearTransition.springify().damping(18)} exiting={FadeOut.duration(200)}>
      <Card order={order} style={[nuevo && styles.nuevo, pasada && { opacity: 0.85 }]}>
        <View style={styles.itemTop}>
          {cita ? <HojaCalendario ymd={r.date} /> : <View style={styles.arteFecha}><ArteTiempo id={arteDeFecha(r)} size={56} /></View>}
          <View style={{ flex: 1, gap: 4 }}>
            <View style={[styles.cuando, dias <= 1 && dias >= 0 && styles.cuandoPronto]}>
              <Text style={[styles.cuandoTexto, dias <= 1 && dias >= 0 && { color: colors.paper }]}>
                {!cita && dias === 0 ? '¡Es hoy!' : cuandoDicho(dias)}
              </Text>
            </View>
            <Text style={styles.itemTitulo}>{r.title}</Text>
            <Text style={type.body}>
              {cita ? fechaDicha(r.date) : fechaDicha(r.date, false)}
              {cita && r.time ? `, ${horaDicha(r.time)}` : ''}
            </Text>
          </View>
        </View>

        {cita && r.notes ? (
          <View style={styles.llevar}>
            <Icon name="check" size={24} color={TIEMPO.hondo} fill="transparent" />
            <Text style={[type.body, { flex: 1 }]}>
              <Text style={type.label}>Llevar: </Text>
              {r.notes}
            </Text>
          </View>
        ) : null}

        {verAvisos && !pasada ? <Avisos r={r} avatar={avatar} /> : null}

        {borrar ? (
          <Confirmar
            pregunta={`¿Borrar "${r.title}"? Ya no te la recordaré.`}
            cargando={del.isPending}
            onNo={() => setBorrar(false)}
            onSi={() => del.mutate(r.id, { onSuccess: () => setBorrar(false) })}
          />
        ) : (
          <View style={styles.itemBotones}>
            {pasada ? (
              <View style={{ flex: 1 }} />
            ) : (
              <BigButton label={verAvisos ? 'Ocultar avisos' : '¿Cuándo me avisas?'} icon="escuchar" kind="soft" onPress={() => setVerAvisos((v) => !v)} style={{ flex: 1 }} />
            )}
            <BotonBorrar label={`Borrar ${r.title}`} onPress={() => setBorrar(true)} />
          </View>
        )}
        {del.isError ? <Notice text="No pudimos borrarla. Intenta otra vez." /> : null}
      </Card>
    </Animated.View>
  );
}

/** Hojita de calendario: día de la semana, número y mes. */
function HojaCalendario({ ymd }: { ymd: string }) {
  const d = new Date(`${ymd}T12:00:00Z`);
  return (
    <View style={styles.hoja} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.hojaArriba}>
        <Text style={styles.hojaSemana}>{fechaDicha(ymd).slice(0, 3).toUpperCase()}</Text>
      </View>
      <Text style={styles.hojaDia}>{d.getUTCDate()}</Text>
      <Text style={styles.hojaMes}>{MESES[d.getUTCMonth()]!.slice(0, 3)}</Text>
    </View>
  );
}

/** Los avisos que dará tu personaje, como burbujas suyas. */
function Avisos({ r, avatar }: { r: Reminder; avatar: AvatarConfig }) {
  const lista = avisosDe(r);
  if (lista.length === 0) return null;
  return (
    <View style={styles.avisos}>
      <Text style={type.label}>Así te lo diré:</Text>
      {lista.map((a, i) => (
        <Animated.View key={`${a.cuando}-${a.texto}`} entering={FadeInDown.delay(i * 140).springify().damping(18)} style={styles.aviso}>
          <View style={styles.avisoCara}>
            <AvatarFace config={avatar} size={44} />
          </View>
          <View style={styles.avisoBurbuja}>
            <Text style={styles.avisoCuando}>{a.cuando}</Text>
            <Text style={type.body}>{a.texto}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/* ---------- Anotar una cita ---------- */

type FormProps = { plegar?: ((plegado: boolean) => void) | undefined; onGuardada: (r: Reminder, cerrar: boolean) => void; onCancelar: () => void };

/** "Miércoles 30": el día elegido, corto, al lado de la pregunta. */
function diaCorto(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  const dia = DIAS[d.getUTCDay()]!;
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d.getUTCDate()}`;
}

function NuevaCita({ plegar, onGuardada, onCancelar }: FormProps) {
  const add = useAddReminder();
  const teclado = useTeclado();
  const scroll = useRef<ScrollViewInstance>(null);
  // Solo cambia qué pregunta se ve; lo que se valida y se guarda es lo mismo.
  const [paso, setPaso] = useState(0);
  // Elegida la clase de cita, queda ella sola y debajo el lugar o el médico.
  const [eligiendo, setEligiendo] = useState(true);
  const [tipo, setTipo] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [fecha, setFecha] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [sinHora, setSinHora] = useState(false);
  const [otra, setOtra] = useState(false);
  const [llevar, setLlevar] = useState<string[]>([]);
  const [llevarOtro, setLlevarOtro] = useState('');
  const [escribirOtro, setEscribirOtro] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const notes = [...LLEVAR.filter((l) => llevar.includes(l.nota)).map((l) => l.nota), llevarOtro.trim()].filter(Boolean).join(', ').slice(0, 160);
  const nombre = titulo.trim().slice(0, 60);

  // En «¿Qué día es?» el calendario necesita toda la tarjeta: se pliegan la escena y el globo, y
  // vuelven al pasar a otra pregunta, al guardar o al cancelar.
  useEffect(() => {
    plegar?.(paso === 1);
  }, [paso, plegar]);
  useEffect(() => () => plegar?.(false), [plegar]);

  // «Otra hora» y «Otra cosa» se abren debajo de las casillas: se baja hasta ellos para que se vean.
  useEffect(() => {
    if (!otra && !escribirOtro) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: !prefersReducedMotion() }), 150);
    return () => clearTimeout(t);
  }, [otra, escribirOtro]);

  const irA = (n: number) => {
    Keyboard.dismiss();
    setOtra(false);
    setEscribirOtro(false);
    setPaso(Math.max(0, Math.min(PREGUNTAS_CITA - 1, n)));
  };

  const siguiente = () => {
    if (paso === 0 && !nombre) return setError('Elige o escribe qué cita es.');
    if (paso === 1 && !fecha) return setError('Elige el día de tu cita en el calendario.');
    setError(null);
    irA(paso + 1);
  };

  const atras = () => {
    setError(null);
    irA(paso - 1);
  };

  const guardando = useRef(false);
  const guardar = async (cerrar: boolean) => {
    if (guardando.current) return;
    // Si falta algo, vuelve a la pregunta que lo pide.
    if (!nombre) {
      irA(0);
      return setError('Elige o escribe qué cita es.');
    }
    if (!fecha) {
      irA(1);
      return setError('Elige el día de tu cita en el calendario.');
    }
    setError(null);
    guardando.current = true;
    try {
      const r = await add.mutateAsync({ kind: 'cita', title: nombre, date: fecha, ...(hora ? { time: hora } : {}), ...(notes ? { notes } : {}) });
      success();
      onGuardada(r, cerrar);
    } catch (e) {
      guardando.current = false;
      setError(e instanceof Error ? e.message : 'No pudimos guardarla. Intenta otra vez.');
    }
  };

  const horas = hora && !HORAS_CITA.includes(hora) ? [...HORAS_CITA, hora] : HORAS_CITA;
  const elegido = TIPOS_CITA.find((t) => t.label === tipo);
  const ultima = paso === PREGUNTAS_CITA - 1;

  useVoiceCommands([
    { phrases: ['guardar cita', 'guardar y terminar'], label: 'Guardar cita', run: () => void guardar(true) },
    { phrases: ['guardar y anotar otra', 'guardar y seguir en agenda', 'guardar y seguir'], label: 'Guardar y anotar otra', run: () => void guardar(false) },
    { phrases: ['siguiente'], label: 'Siguiente', run: () => { if (!ultima) siguiente(); } },
    { phrases: ['atrás', 'pregunta anterior'], label: 'Atrás', run: () => { if (paso > 0 && !guardando.current) atras(); } },
    { phrases: ['cancelar'], label: 'Cancelar', run: () => { if (!guardando.current) onCancelar(); } },
  ]);

  return (
    <ConPie
      scrollRef={scroll}
      pie={
        <PiePreguntas
          paso={paso}
          ultima={ultima}
          error={error}
          teclado={teclado}
          enlaces={!otra}
          guardar={{ texto: 'Guardar cita', etiqueta: 'Guardar cita y terminar', cargando: add.isPending, onPress: () => void guardar(true) }}
          onOtra={() => void guardar(false)}
          onSiguiente={siguiente}
          onAtras={atras}
          onCancelar={onCancelar}
        />
      }
    >
      <Animated.View key={paso} entering={FadeIn.duration(220)} style={styles.pregunta}>
        {teclado ? null : <Text style={type.label}>{`Pregunta ${paso + 1} de ${PREGUNTAS_CITA}`}</Text>}

        {paso === 0 ? (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿Qué cita es?
            </Text>
            {elegido && !eligiendo ? (
              <>
                {teclado ? null : (
                  <>
                    <Opcion label={elegido.label} dibujo={<ArteTiempo id={elegido.arte} size={34} />} on onPress={() => setEligiendo(true)} />
                    <Enlace texto="Cambiar" etiqueta="Elegir otra clase de cita" onPress={() => setEligiendo(true)} />
                  </>
                )}
                <TextField
                  id="cita-titulo"
                  label={elegido.label === 'Otra' ? 'Escribe qué cita es' : 'Puedes agregar el lugar o el médico'}
                  value={titulo}
                  onChangeText={(t) => {
                    setTitulo(t);
                    setError(null);
                  }}
                  placeholder="Por ejemplo: Cardiólogo"
                  maxLength={60}
                  autoFocus={elegido.label === 'Otra'}
                />
              </>
            ) : (
              <View style={styles.opciones}>
                {TIPOS_CITA.map((t) => (
                  <Opcion
                    key={t.label}
                    label={t.label}
                    dibujo={<ArteTiempo id={t.arte} size={34} />}
                    on={tipo === t.label}
                    onPress={() => {
                      // Volver a tocar la misma deja lo que ya se escribió.
                      if (tipo !== t.label) {
                        setTipo(t.label);
                        setTitulo(t.label === 'Otra' ? '' : t.label);
                      }
                      setEligiendo(false);
                      setError(null);
                    }}
                  />
                ))}
              </View>
            )}
          </>
        ) : paso === 1 ? (
          <>
            {/* El día elegido va al lado de la pregunta: así el mes entero queda a la vista. */}
            <View style={styles.tituloFila}>
              <Text style={[type.title, { flex: 1 }]} accessibilityRole="header">
                ¿Qué día es?
              </Text>
              {fecha ? (
                <Animated.Text
                  key={fecha}
                  entering={FadeIn}
                  style={styles.elegido}
                  accessibilityLabel={`Elegiste el ${fechaDicha(fecha)}`}
                  accessibilityLiveRegion="polite"
                >
                  {diaCorto(fecha)}
                </Animated.Text>
              ) : null}
            </View>
            <Calendario
              valor={fecha}
              desde={hoy()}
              onElegir={(d) => {
                setFecha(d);
                setError(null);
              }}
            />
          </>
        ) : paso === 2 ? (
          <>
            {/* «Aún no sé» va junto a la pregunta: así las horas caben enteras debajo. */}
            <View style={styles.tituloFila}>
              <Text style={[type.title, { flex: 1 }]} accessibilityRole="header">
                ¿A qué hora?
              </Text>
              <Chip
                label="Aún no sé"
                on={sinHora}
                onPress={() => {
                  setSinHora(!sinHora);
                  setHora(null);
                }}
              />
            </View>
            <Rejilla>
              {horas.map((h) => {
                const c = horaCorta(h);
                return (
                  <Casilla
                    key={h}
                    label={c.hora}
                    sub={c.parte}
                    a11y={horaDicha(h)}
                    on={hora === h}
                    onPress={() => {
                      setHora(hora === h ? null : h);
                      setSinHora(false);
                    }}
                  />
                );
              })}
              {otra ? null : <Casilla key="otra" label="Otra hora" on={false} onPress={() => setOtra(true)} />}
            </Rejilla>
            {otra ? (
              <OtraHora
                inicial={hora ?? '09:00'}
                onCancelar={() => setOtra(false)}
                onListo={(t) => {
                  setOtra(false);
                  setHora(t);
                  setSinHora(false);
                }}
              />
            ) : null}
          </>
        ) : (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿Qué debes llevar?
            </Text>
            {/* Mientras se escribe «otra cosa», quedan solo la pregunta y el campo. */}
            {teclado ? null : (
              <Rejilla columnas={2}>
                {LLEVAR.map((l) => (
                  <Casilla
                    key={l.nota}
                    label={l.label}
                    on={llevar.includes(l.nota)}
                    onPress={() => setLlevar((v) => (v.includes(l.nota) ? v.filter((x) => x !== l.nota) : [...v, l.nota]))}
                  />
                ))}
              </Rejilla>
            )}
            {/* Lo poco usado va como enlace; el campo queda abierto si ya tiene algo escrito. */}
            {escribirOtro || llevarOtro.trim() !== '' ? (
              <TextField
                id="cita-llevar"
                label="Otra cosa (si quieres)"
                value={llevarOtro}
                onChangeText={setLlevarOtro}
                placeholder="Por ejemplo: radiografías"
                maxLength={60}
                autoFocus={escribirOtro}
              />
            ) : (
              <Enlace texto="Escribir otra cosa" onPress={() => setEscribirOtro(true)} />
            )}
          </>
        )}
      </Animated.View>
    </ConPie>
  );
}

/* ---------- Anotar una fecha especial ---------- */

function NuevaFecha({ plegar, onGuardada, onCancelar }: FormProps) {
  const add = useAddReminder();
  const teclado = useTeclado();
  // Solo cambia qué pregunta se ve; lo que se valida y se guarda es lo mismo.
  const [paso, setPaso] = useState(0);
  const [tipo, setTipo] = useState(TIPOS_FECHA[0]!);
  const [nombre, setNombre] = useState('');
  const [fecha, setFecha] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const texto = nombre.trim();
  const titulo = (tipo.prefijo ? `${tipo.prefijo} ${texto}` : texto).slice(0, 60);
  const faltaNombre = tipo.prefijo ? '¿De quién es? Escribe su nombre.' : 'Escribe qué fecha es.';

  // El calendario va primero y necesita toda la tarjeta; la segunda pregunta, con su pie más alto,
  // tampoco cabe con el globo. Se pliegan la escena y el globo mientras se anota la fecha.
  useEffect(() => {
    plegar?.(true);
    return () => plegar?.(false);
  }, [plegar]);

  const irA = (n: number) => {
    Keyboard.dismiss();
    setPaso(Math.max(0, Math.min(PREGUNTAS_FECHA - 1, n)));
  };

  const siguiente = () => {
    if (paso === 0 && !fecha) return setError('Elige el día en el calendario.');
    setError(null);
    irA(paso + 1);
  };

  const atras = () => {
    setError(null);
    irA(paso - 1);
  };

  const guardando = useRef(false);
  const guardar = async (cerrar: boolean) => {
    if (guardando.current) return;
    // Si falta algo, vuelve a la pregunta que lo pide.
    if (!texto) {
      irA(1);
      return setError(faltaNombre);
    }
    if (!fecha) {
      irA(0);
      return setError('Elige el día en el calendario.');
    }
    setError(null);
    guardando.current = true;
    try {
      const r = await add.mutateAsync({ kind: 'fecha', title: titulo, date: fecha });
      success();
      onGuardada(r, cerrar);
    } catch (e) {
      guardando.current = false;
      setError(e instanceof Error ? e.message : 'No pudimos guardarla. Intenta otra vez.');
    }
  };

  const ultima = paso === PREGUNTAS_FECHA - 1;

  useVoiceCommands([
    { phrases: ['guardar fecha', 'guardar y terminar'], label: 'Guardar fecha', run: () => void guardar(true) },
    { phrases: ['guardar y anotar otra', 'guardar y seguir en agenda', 'guardar y seguir'], label: 'Guardar y anotar otra', run: () => void guardar(false) },
    { phrases: ['siguiente'], label: 'Siguiente', run: () => { if (!ultima) siguiente(); } },
    { phrases: ['atrás', 'pregunta anterior'], label: 'Atrás', run: () => { if (paso > 0 && !guardando.current) atras(); } },
    { phrases: ['cancelar'], label: 'Cancelar', run: () => { if (!guardando.current) onCancelar(); } },
  ]);

  return (
    <ConPie
      pie={
        <PiePreguntas
          paso={paso}
          ultima={ultima}
          error={error}
          teclado={teclado}
          guardar={{ texto: 'Guardar fecha', etiqueta: 'Guardar fecha y terminar', cargando: add.isPending, onPress: () => void guardar(true) }}
          onOtra={() => void guardar(false)}
          onSiguiente={siguiente}
          onAtras={atras}
          onCancelar={onCancelar}
        />
      }
    >
      <Animated.View key={paso} entering={FadeIn.duration(220)} style={styles.pregunta}>
        {teclado ? null : <Text style={type.label}>{`Pregunta ${paso + 1} de ${PREGUNTAS_FECHA}`}</Text>}

        {paso === 0 ? (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿Qué día es?
            </Text>
            {/* Antes de elegir, que se repite cada año; después, el día elegido. */}
            {fecha ? (
              <Animated.Text key={fecha} entering={FadeIn} style={[type.label, styles.linea, { color: TIEMPO.hondo }]} accessibilityLiveRegion="polite">
                Cada {fechaDicha(fecha, false)}.
              </Animated.Text>
            ) : (
              <Text style={[type.bodyMuted, styles.linea]}>Se repite todos los años.</Text>
            )}
            <Calendario
              valor={fecha}
              onElegir={(d) => {
                setFecha(d);
                setError(null);
              }}
            />
          </>
        ) : (
          <>
            <Text style={type.title} accessibilityRole="header">
              ¿Qué fecha es?
            </Text>
            {/* Mientras se escribe, la etiqueta del campo ya dice de qué fecha es. */}
            {teclado ? null : (
              <Chips>
                {TIPOS_FECHA.map((t) => (
                  <Chip key={t.label} label={t.label} on={tipo.label === t.label} onPress={() => setTipo(t)} />
                ))}
              </Chips>
            )}
            <TextField
              id="fecha-nombre"
              label={tipo.prefijo ? `${tipo.prefijo}…` : 'Escribe qué fecha es'}
              value={nombre}
              onChangeText={(t) => {
                setNombre(t);
                setError(null);
              }}
              placeholder={tipo.prefijo ? 'Por ejemplo: mi hija Rosa' : 'Por ejemplo: Bautizo de Lucía'}
              maxLength={45}
            />
          </>
        )}
      </Animated.View>
    </ConPie>
  );
}

/**
 * El pie de las preguntas. En la primera, «Siguiente» ancha y «Cancelar» angosta; en las del medio,
 * «Siguiente» sola; en la última, «Guardar» sola y «Guardar y anotar otra» como enlace. Desde la
 * segunda, «Atrás» y «Cancelar» van como enlaces; se pliegan mientras se escribe (para que la
 * pregunta y su botón queden a la vista) y mientras está abierto «Otra hora», que trae su propio
 * «Cancelar».
 */
function PiePreguntas({
  paso,
  ultima,
  error,
  teclado,
  enlaces = true,
  guardar,
  onOtra,
  onSiguiente,
  onAtras,
  onCancelar,
}: {
  paso: number;
  ultima: boolean;
  error: string | null;
  teclado: boolean;
  enlaces?: boolean;
  guardar: Accion;
  onOtra: () => void;
  onSiguiente: () => void;
  onAtras: () => void;
  onCancelar: () => void;
}) {
  const siguiente: Accion = { texto: 'Siguiente', icono: 'derecha', onPress: onSiguiente };
  return (
    <>
      {error ? <Notice text={error} /> : null}
      {paso === 0 ? (
        <PieAcciones alto={ALTO_PIE} principal={siguiente} secundaria={{ texto: 'Cancelar', onPress: onCancelar }} />
      ) : ultima ? (
        <PieAcciones
          alto={ALTO_PIE}
          principal={{ icono: 'check', ...guardar }}
          enlace={teclado ? null : { texto: 'Guardar y anotar otra', desactivado: guardar.cargando === true, onPress: onOtra }}
        />
      ) : (
        <PieAcciones alto={ALTO_PIE} principal={siguiente} />
      )}
      {paso > 0 && enlaces && !teclado ? <EnlacesPaso onAtras={onAtras} onCancelar={onCancelar} desactivado={guardar.cargando === true} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  anotar: { flexDirection: 'row', gap: space.sm },
  vacia: { flex: 1, gap: space.md, justifyContent: 'center' },
  anotarGrande: { flex: 1, maxHeight: 200 },
  anotarTextoGrande: { fontSize: 24, lineHeight: 29 },
  centrado: { textAlign: 'center' },
  pregunta: { gap: space.xs },
  linea: { minHeight: 25 },
  // El día elegido, en una pastilla al lado de «¿Qué día es?».
  elegido: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    color: TIEMPO.hondo,
    backgroundColor: TIEMPO.suave,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  opciones: { gap: 6 },
  tituloFila: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  anotarBoton: {
    minHeight: 132,
    borderRadius: radius.lg,
    backgroundColor: TIEMPO.suave,
    borderWidth: 2,
    borderBottomWidth: 7,
    borderColor: TIEMPO.borde,
    borderBottomColor: TIEMPO.color,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: space.sm,
  },
  anotarTexto: { fontFamily: fonts.display, fontSize: 19, lineHeight: 24, color: TIEMPO.hondo, textAlign: 'center' },
  nuevo: { borderWidth: 3, borderColor: TIEMPO.color },
  itemTop: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  itemTitulo: { fontFamily: fonts.display, fontSize: 23, lineHeight: 29, color: colors.ink },
  itemBotones: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  cuando: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 3, backgroundColor: TIEMPO.suave },
  cuandoPronto: { backgroundColor: TIEMPO.hondo },
  cuandoTexto: { fontFamily: fonts.display, fontSize: 17, color: TIEMPO.hondo },
  arteFecha: { width: 72, height: 80, borderRadius: radius.md, backgroundColor: '#FFF1F6', alignItems: 'center', justifyContent: 'center' },
  hoja: { width: 72, borderRadius: radius.md, backgroundColor: colors.paper, borderWidth: 2, borderBottomWidth: 5, borderColor: TIEMPO.borde, overflow: 'hidden', alignItems: 'center', paddingBottom: 6 },
  hojaArriba: { alignSelf: 'stretch', backgroundColor: TIEMPO.color, paddingVertical: 3, alignItems: 'center' },
  hojaSemana: { fontFamily: fonts.display, fontSize: 16, color: colors.paper, letterSpacing: 1 },
  hojaDia: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: colors.ink },
  hojaMes: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 18, color: colors.ink2 },
  llevar: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.sm, borderRadius: radius.md, backgroundColor: TIEMPO.suave },
  avisos: { gap: space.sm },
  aviso: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  avisoCara: { borderRadius: 14, overflow: 'hidden', backgroundColor: colors.paper, ...shadow.soft },
  avisoBurbuja: {
    flex: 1,
    gap: 2,
    padding: space.sm + 2,
    borderRadius: 20,
    borderBottomLeftRadius: 6,
    backgroundColor: colors.paper2,
    borderWidth: 1.5,
    borderColor: colors.line,
    minHeight: TOUCH,
  },
  avisoCuando: { fontFamily: fonts.display, fontSize: 17, color: TIEMPO.hondo },
});
