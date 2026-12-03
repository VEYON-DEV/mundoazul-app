/*
 * Lista del mercado (Bosque de la Mente): recordar la lista de compras, una
 * tarea de todos los días. Se basa en:
 * - Estimulación cognitiva con actividades significativas y sin presión de
 *   tiempo (Woods et al., Cochrane 2012; OMS, guía ICOPE 2019).
 * - Entrenamiento de memoria con estrategia de imaginación visual (estudio
 *   ACTIVE, Ball et al., JAMA 2002): "imagina que lo pones en tu canasta".
 * - Una pausa breve con otra tarea antes de recordar, para que no sea solo
 *   memoria inmediata (Peterson y Peterson, 1959).
 * - Dificultad que sigue al último resultado, de 3 a 6 productos (Lampit et
 *   al., PLoS Med 2014). Se celebra lo recordado y lo que faltó solo se muestra.
 * Fases: mirar la lista → pagar con monedas → recordar → ver cómo te fue.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, ZoomIn } from 'react-native-reanimated';
import { success } from '../../../lib/feedback';
import { useVoiceCommands, type VoiceCommand } from '../../../lib/voice';
import { colors, fonts, motion, radius, shadow, space, type } from '../../../theme';
import { PieAcciones } from '../../../ui/adn';
import { Celebration } from '../../../ui/Celebration';
import { Icon } from '../../../ui/icons';
import { FOOD_NAME, FoodIcon, type FoodId } from '../../../ui/illustrations/food';
import { Card } from '../../../ui/kit';
import { Appear, PressableScale } from '../../../ui/motion';
import type { ActivityProps, ActivityResult } from '../types';
import { useFeedbackAdvance } from '../use-feedback-advance';
import {
  barajar,
  type Casilla,
  elegir,
  enumerar,
  type Escala,
  guardarNivel,
  MENTE,
  MERCADO,
  nivelActual,
  nombreDicho,
  Rejilla,
  siguienteNivel,
  useUltimo,
} from './comun';

type Fase = 'mirar' | 'pausa' | 'recordar' | 'resultado';
type Hablar = (texto: string) => void;

/** Empieza con 4 productos; sube a 5-6 con 80 o más y baja hasta 3 con menos de 50. */
const ESCALA: Escala = { pasos: [3, 4, 5, 6], inicial: 4, sube: 80, baja: 50 };

/** Cada cuánto el foco pasa al siguiente producto de la lista. */
const PASO_FOCO = 1600;

type Sol = 1 | 2 | 5;
/** Pagos con monedas de S/ 1, S/ 2 y S/ 5: suman entre 3 y 8 soles. */
const PAGOS: readonly (readonly Sol[])[] = [
  [2, 1, 1],
  [2, 2, 1],
  [5, 1],
  [5, 2],
  [2, 2, 2],
  [5, 2, 1],
  [2, 1, 1, 1],
];

interface Ronda {
  lista: FoodId[];
  /** Lo que se muestra al recordar: la lista mezclada con otros productos. */
  opciones: FoodId[];
  pago: readonly Sol[];
}

function nuevaRonda(n: number): Ronda {
  const lista = elegir(MERCADO, n);
  const resto = MERCADO.filter((id) => !lista.includes(id));
  return {
    lista,
    opciones: barajar([...lista, ...elegir(resto, (n <= 4 ? 9 : 12) - n)]),
    pago: PAGOS[Math.floor(Math.random() * PAGOS.length)]!,
  };
}

export default function ListaCompras({ activity, onComplete, say, mostrar }: ActivityProps) {
  const decir = useUltimo(say);
  const hablar = useCallback<Hablar>((t) => decir.current(t), [decir]);
  const mostrarUltimo = useUltimo(mostrar);
  const mostrarCorto = useCallback<Hablar>((t) => mostrarUltimo.current?.(t), [mostrarUltimo]);
  const [ronda] = useState(() => nuevaRonda(nivelActual(activity.id, ESCALA)));
  const [fase, setFase] = useState<Fase>('mirar');
  const [elegidos, setElegidos] = useState<FoodId[]>([]);

  const aPausa = useCallback(() => setFase('pausa'), []);
  const aRecordar = useCallback(() => setFase('recordar'), []);
  const aResultado = useCallback((sel: FoodId[]) => {
    setElegidos(sel);
    setFase('resultado');
  }, []);

  return (
    <Appear key={fase} style={styles.fase}>
      {fase === 'mirar' ? (
        <Mirar lista={ronda.lista} intro={activity.intro} hablar={hablar} mostrar={mostrarCorto} onListo={aPausa} />
      ) : fase === 'pausa' ? (
        <Pausa pago={ronda.pago} hablar={hablar} say={say} onSeguir={aRecordar} />
      ) : fase === 'recordar' ? (
        <Recordar total={ronda.lista.length} opciones={ronda.opciones} hablar={hablar} onListo={aResultado} />
      ) : (
        <Resultado actividad={activity.id} lista={ronda.lista} elegidos={elegidos} hablar={hablar} mostrar={mostrarCorto} onTerminar={onComplete} />
      )}
    </Appear>
  );
}

/* ---------- 1. Mirar la lista ---------- */

function Mirar({ lista, intro, hablar, mostrar, onListo }: { lista: FoodId[]; intro: string; hablar: Hablar; mostrar: Hablar; onListo: () => void }) {
  // Cada lectura (la primera y "leer otra vez") recorre la lista con un foco suave.
  const [lectura, setLectura] = useState(0);
  const [foco, setFoco] = useState<number | null>(null);
  const releer = useCallback(() => setLectura((v) => v + 1), []);

  useEffect(() => {
    const nombres = enumerar(lista.map(nombreDicho));
    hablar(lectura === 0 ? `${intro} Tu lista tiene ${lista.length} productos: ${nombres}.` : `Tu lista: ${nombres}.`);
    // La voz dice todo; en el globo queda lo que hay que hacer.
    mostrar(`Mira la lista y recuerda los ${lista.length} productos.`);
    let i = 0;
    setFoco(0);
    const id = setInterval(() => {
      i += 1;
      setFoco(i < lista.length ? i : null);
      if (i >= lista.length) clearInterval(id);
    }, PASO_FOCO);
    return () => clearInterval(id);
    // Solo al empezar y en cada "leer otra vez".
  }, [lectura]);

  const comandos = useMemo<VoiceCommand[]>(
    () => [
      { phrases: ['ya lo memorice', 'ya me la se', 'listo', 'ya'], label: 'Ya lo memoricé', run: onListo },
      { phrases: ['repetir lista', 'repetir', 'leer otra vez', 'otra vez'], label: 'Repetir la lista', run: releer },
    ],
    [onListo, releer],
  );
  useVoiceCommands(comandos);

  const { fontScale } = useWindowDimensions();
  const impar = lista.length % 2 === 1;
  return (
    <>
      {/* Sin título: tu personaje ya lo dice en el globo, y así la lista entera cabe a la vista. */}
      <View style={styles.encabezado}>
        <Text style={styles.kicker} accessibilityRole="header" accessibilityLabel={`Tu lista: ${lista.length} productos`}>
          TU LISTA · {lista.length} PRODUCTOS
        </Text>
        <LinearGradient colors={[MENTE.color, '#B9A4F8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.raya} />
      </View>
      {/* Las tarjetas se ajustan al alto que queda: con 5 o 6 productos también se ven todas. */}
      <Rejilla
        items={lista}
        columnas={2}
        gap={space.sm}
        altoMin={Math.round(60 + NOMBRE_LINEA * fontScale)}
        altoMax={180}
        render={(id, c, i) => {
          // Con una lista impar, la última ocupa la fila entera.
          const entera = impar && i === lista.length - 1;
          return <ItemLista key={id} id={id} orden={i} ancho={entera ? c.fila : c.ancho} alto={c.alto} entera={entera} enFoco={foco === i} />;
        }}
      />
      {/* Con pocos productos sobra lugar para el truco de la canasta. */}
      {lista.length <= 4 ? (
        <Appear order={lista.length + 2} style={styles.truco}>
          <Icon name="info" size={28} color={MENTE.hondo} fill={MENTE.suave} />
          <Text style={[type.bodyMuted, { flex: 1 }]}>Un truco: imagina que vas poniendo cada producto en tu canasta.</Text>
        </Appear>
      ) : null}
      <PieAcciones
        principal={{ texto: 'Ya lo memoricé', icono: 'check', onPress: onListo, pista: 'Pasa a la siguiente parte; la lista se esconde' }}
        secundaria={{ texto: 'Escuchar', icono: 'escuchar', onPress: releer, etiqueta: 'Escuchar la lista otra vez' }}
      />
    </>
  );
}

/** Alto de la línea del nombre en las tarjetas de la lista. */
const NOMBRE_LINEA = 28;

const ItemLista = memo(function ItemLista({
  id,
  orden,
  ancho,
  alto,
  entera,
  enFoco,
}: {
  id: FoodId;
  orden: number;
  ancho: number;
  alto: number;
  /** Ocupa la fila entera: el dibujo y el nombre van lado a lado. */
  entera: boolean;
  enFoco: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const escala = useSharedValue(1);
  useEffect(() => {
    escala.value = withSpring(enFoco ? 1.04 : 1, motion.pop);
  }, [enFoco, escala]);
  const animado = useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }));
  // El dibujo usa lo que dejan los bordes, el relleno y (si va encima) el nombre.
  const dibujo = entera
    ? Math.min(96, alto - 22, ancho * 0.35)
    : Math.min(88, alto - 24 - Math.ceil(NOMBRE_LINEA * fontScale), ancho * 0.55);
  return (
    <Appear order={orden + 1}>
      <Animated.View
        accessible
        accessibilityLabel={`${orden + 1}: ${FOOD_NAME[id]}`}
        style={[styles.item, entera && styles.itemEntera, { width: ancho, height: alto }, enFoco && styles.itemFoco, animado]}
      >
        <View style={[styles.numero, enFoco && { backgroundColor: colors.azul }]}>
          <Text style={[styles.numeroTexto, enFoco && { color: colors.paper }]}>{orden + 1}</Text>
        </View>
        <FoodIcon id={id} size={Math.round(Math.max(28, dibujo))} />
        <Text style={[styles.itemNombre, entera && styles.itemNombreEntero]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {FOOD_NAME[id]}
        </Text>
      </Animated.View>
    </Appear>
  );
});

/* ---------- 2. Pausa: pagar con monedas ---------- */

const NUMEROS: Record<number, string> = { 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho', 9: 'nueve' };
const soles = (n: number) => (n === 1 ? '1 sol' : `${n} soles`);

function Pausa({ pago, hablar, say, onSeguir }: { pago: readonly Sol[]; hablar: Hablar; say: ActivityProps['say']; onSeguir: () => void }) {
  const total = pago.reduce<number>((a, b) => a + b, 0);
  const [opciones] = useState(() => barajar([total - 1, total, total + 1]));
  const [respuesta, setRespuesta] = useState<number | null>(null);
  useFeedbackAdvance({
    line: respuesta === null ? '' : `${respuesta === total ? '¡Exacto! ' : ''}Son ${soles(total)}. Ahora vamos con tu lista.`,
    minimumMs: 3500,
    say,
    onAdvance: onSeguir,
  });

  useEffect(() => {
    hablar('Antes de recordar tu lista, una pregunta rápida: ¿cuánto suman estas monedas?');
  }, [hablar]);

  const responder = useCallback(
    (n: number) => {
      if (respuesta !== null) return;
      setRespuesta(n);
      if (n === total) success();
    },
    [respuesta, total],
  );

  const comandos = useMemo<VoiceCommand[]>(
    () =>
      respuesta === null
        ? opciones.map((n) => ({ phrases: [String(n), NUMEROS[n] ?? String(n), `${NUMEROS[n]} soles`], label: soles(n), run: () => responder(n) }))
        : [{ phrases: ['seguir', 'continuar', 'listo', 'mi lista'], label: 'Seguir con mi lista', run: onSeguir }],
    [onSeguir, opciones, respuesta, responder],
  );
  useVoiceCommands(comandos);

  // La pregunta la hace tu personaje en el globo: aquí van las monedas grandes y las respuestas.
  return (
    <ScrollView contentContainerStyle={styles.pausa} showsVerticalScrollIndicator={false}>
      <Card order={1} style={styles.monedero}>
        <View style={styles.monedas} accessible accessibilityLabel={`¿Cuánto suman estas monedas? ${enumerar(pago.map(soles))}`}>
          {pago.map((valor, i) => (
            <Moneda key={i} valor={valor} orden={i} />
          ))}
        </View>
      </Card>
      <View style={styles.respuestas} accessibilityRole="radiogroup" accessibilityLabel="¿Cuánto suman?">
        {opciones.map((n, i) => {
          const elegida = respuesta === n;
          const correcta = respuesta !== null && n === total;
          return (
            <Appear key={n} order={i + 2} style={{ flex: 1 }}>
              <PressableScale
                scaleTo={0.92}
                accessibilityRole="radio"
                accessibilityLabel={soles(n)}
                accessibilityState={{ checked: elegida, disabled: respuesta !== null }}
                disabled={respuesta !== null}
                onPress={() => responder(n)}
                style={[
                  styles.respuesta,
                  shadow.soft,
                  correcta && styles.respuestaOk,
                  respuesta !== null && !correcta && !elegida && styles.respuestaApagada,
                ]}
              >
                <Text style={[styles.respuestaTexto, correcta && { color: colors.ok }]}>S/ {n}</Text>
                {correcta ? (
                  <Animated.View entering={ZoomIn.springify().damping(10)} style={[styles.marca, { backgroundColor: colors.ok }]}>
                    <Icon name="check" size={20} color={colors.paper} fill="transparent" />
                  </Animated.View>
                ) : null}
              </PressableScale>
            </Appear>
          );
        })}
      </View>
    </ScrollView>
  );
}

/** Moneda peruana dibujada: S/ 1 plateada; S/ 2 y S/ 5 bimetálicas. */
function Moneda({ valor, orden }: { valor: Sol; orden: number }) {
  const size = valor === 5 ? 120 : valor === 2 ? 108 : 98;
  const plata = ['#F4F6FA', '#B9C1CE'] as const;
  const oro = ['#FBE7A1', '#D9A93A'] as const;
  const anillo = valor === 5 ? oro : plata;
  const centro = valor === 2 ? oro : plata;
  return (
    <Animated.View entering={ZoomIn.delay(150 + orden * 120).springify().damping(11)} style={[styles.moneda, shadow.soft, { width: size, height: size, borderRadius: size / 2 }]}>
      <LinearGradient colors={anillo} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} />
      <LinearGradient
        colors={centro}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: size * 0.7, height: size * 0.7, borderRadius: size * 0.35, borderWidth: 1.5, borderColor: 'rgba(14,42,92,0.18)' }}
      />
      <Text style={styles.monedaTexto}>S/ {valor}</Text>
    </Animated.View>
  );
}

/* ---------- 3. Recordar ---------- */

function Recordar({ total, opciones, hablar, onListo }: { total: number; opciones: FoodId[]; hablar: Hablar; onListo: (sel: FoodId[]) => void }) {
  const [elegidos, setElegidos] = useState<FoodId[]>([]);
  const actual = useRef<FoodId[]>([]);
  // Lo dice tu personaje en el globo; frases cortas para que los productos quepan a la vista.
  const avisoTexto = `Ya elegiste ${total}. Toca uno para quitarlo.`;

  useEffect(() => {
    hablar(`¿Qué había en tu lista? Toca los ${total} productos.`);
  }, [hablar, total]);

  const alternar = useCallback(
    (id: FoodId) => {
      const antes = actual.current;
      if (!antes.includes(id) && antes.length >= total) {
        hablar(avisoTexto);
        return;
      }
      const luego = antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id];
      actual.current = luego;
      setElegidos(luego);
    },
    [avisoTexto, hablar, total],
  );
  const listo = useCallback(() => onListo(actual.current), [onListo]);

  const comandos = useMemo<VoiceCommand[]>(
    () => [
      ...opciones.map((id) => ({ phrases: [nombreDicho(id), nombreDicho(id).split(' ')[0]!], label: FOOD_NAME[id], run: () => alternar(id) })),
      { phrases: ['listo', 'termine', 'ya esta', 'no recuerdo'], label: 'Listo', run: listo },
    ],
    [alternar, listo, opciones],
  );
  useVoiceCommands(comandos);

  const n = elegidos.length;
  const { fontScale } = useWindowDimensions();
  return (
    <>
      {/* La pregunta va en el globo; aquí solo cuántos llevas. */}
      <Text style={styles.cuenta} accessibilityRole="header" accessibilityLiveRegion="polite">
        Elegiste {n} de {total}
      </Text>
      <Rejilla
        items={opciones}
        columnas={3}
        altoMin={Math.round(54 + OPCION_LINEA * fontScale)}
        altoMax={150}
        render={(id, c, i) => <Opcion key={id} id={id} casilla={c} orden={i} marcado={elegidos.includes(id)} onAlternar={alternar} />}
      />
      {/* Sin nada elegido, la salida es ver la lista: blanca, para que no parezca lo esperado. */}
      <PieAcciones
        principal={{
          texto: n === 0 ? 'No recuerdo, ver la lista' : 'Listo',
          icono: n === 0 ? 'ojo' : 'check',
          variante: n === 0 ? 'claro' : 'principal',
          onPress: listo,
        }}
      />
    </>
  );
}

/** Alto de una línea del nombre en las casillas de tres columnas. */
const OPCION_LINEA = 22;

/** Tamaño del dibujo y líneas del nombre para que todo quepa en la casilla. */
function useCasilla({ ancho, alto }: Casilla, maximo: number) {
  const { fontScale } = useWindowDimensions();
  const linea = Math.ceil(OPCION_LINEA * fontScale);
  // Bordes, relleno y separación ocupan 23; el resto es del dibujo y el nombre.
  const libre = alto - 23;
  const lineas = libre - 2 * linea >= 48 ? 2 : 1;
  return { dibujo: Math.max(24, Math.min(maximo, Math.round(ancho * 0.62), libre - lineas * linea)), lineas };
}

const Opcion = memo(function Opcion({
  id,
  casilla,
  orden,
  marcado,
  onAlternar,
}: {
  id: FoodId;
  casilla: Casilla;
  orden: number;
  marcado: boolean;
  onAlternar: (id: FoodId) => void;
}) {
  const { dibujo, lineas } = useCasilla(casilla, 76);
  return (
    <Appear order={orden * 0.6}>
      <PressableScale
        scaleTo={0.93}
        accessibilityRole="checkbox"
        accessibilityLabel={FOOD_NAME[id]}
        accessibilityState={{ checked: marcado }}
        accessibilityHint={marcado ? 'Toca para quitarlo' : 'Toca si estaba en tu lista'}
        onPress={() => onAlternar(id)}
        style={[styles.opcion, { width: casilla.ancho, height: casilla.alto }, marcado ? styles.opcionOn : shadow.soft]}
      >
        <FoodIcon id={id} size={dibujo} />
        <Text style={[styles.opcionNombre, marcado && { color: colors.azulHondo }]} numberOfLines={lineas} adjustsFontSizeToFit minimumFontScale={0.75}>
          {FOOD_NAME[id]}
        </Text>
        {marcado ? (
          <Animated.View entering={ZoomIn.springify().damping(10)} style={styles.marca}>
            <Icon name="check" size={20} color={colors.paper} fill="transparent" />
          </Animated.View>
        ) : null}
      </PressableScale>
    </Appear>
  );
});

/* ---------- 4. Cómo te fue ---------- */

function Resultado({
  actividad,
  lista,
  elegidos,
  hablar,
  mostrar,
  onTerminar,
}: {
  actividad: string;
  lista: FoodId[];
  elegidos: FoodId[];
  hablar: Hablar;
  /** Cambia el globo sin hablar. */
  mostrar: Hablar;
  onTerminar: (r: ActivityResult) => void;
}) {
  const total = lista.length;
  const recordados = lista.filter((id) => elegidos.includes(id));
  const faltaron = lista.filter((id) => !elegidos.includes(id));
  const r = recordados.length;
  const score = Math.round((r / total) * 100);
  const proximo = siguienteNivel(total, score, ESCALA);
  const [estallido, setEstallido] = useState(0);

  const titulo =
    r === total ? '¡Recordaste toda la lista!' : r * 2 >= total ? `¡Muy bien! Recordaste ${r} de ${total}.` : r > 0 ? `Recordaste ${r} de ${total}.` : 'Esta vez la lista se escondió.';
  const detalle =
    r === total
      ? 'Ni un solo producto olvidado. Tu memoria está en forma.'
      : r === 0
        ? 'Es normal. Mira cuáles eran: verlos otra vez ayuda a recordarlos.'
        : faltaron.length === 1
          ? 'Mira el que faltó: verlo otra vez ayuda a fijarlo.'
          : 'Mira los que faltaron: verlos otra vez ayuda a fijarlos.';
  const siguiente =
    proximo > total ? `La próxima lista tendrá ${proximo} productos: un reto más.` : proximo < total ? `La próxima lista será más corta: ${proximo} productos.` : null;

  useEffect(() => {
    guardarNivel(actividad, proximo);
    if (r > 0) success();
    if (r * 2 >= total) setEstallido(1);
    const otros = faltaron.length
      ? ` También ${faltaron.length === 1 ? 'estaba' : 'estaban'} en la lista: ${enumerar(faltaron.map(nombreDicho))}.`
      : '';
    hablar(`${titulo}${otros}`);
    // Los que faltaron se dicen en voz alta y se ven abajo; el globo queda corto.
    if (otros) mostrar(titulo);
    // Una sola vez al llegar a esta fase.
  }, []);

  const terminar = useCallback(
    () => onTerminar({ score, data: { recordados: r, total, equivocados: elegidos.length - r } }),
    [elegidos.length, onTerminar, r, score, total],
  );
  const comandos = useMemo<VoiceCommand[]>(() => [{ phrases: ['terminar', 'listo', 'seguir'], label: 'Terminar', run: terminar }], [terminar]);
  useVoiceCommands(comandos);

  // Toda la lista en una sola rejilla: primero lo recordado (en verde, con check) y luego lo que faltó.
  const productos = [...recordados, ...faltaron];
  const leyenda = r === total ? 'Lo que recordaste' : r === 0 ? 'Así era tu lista' : 'En verde, lo que recordaste';
  const { fontScale } = useWindowDimensions();

  return (
    <>
      {/* El globo ya dice cómo te fue: aquí la medalla y lo que sigue. */}
      <Appear order={0}>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${titulo} ${detalle}${siguiente ? ` ${siguiente}` : ''}`}
          style={styles.resumen}
        >
          <LinearGradient colors={[MENTE.color, MENTE.hondo]} style={styles.medalla}>
            <Text style={styles.medallaNumero}>{r}</Text>
            <Text style={styles.medallaDe}>de {total}</Text>
          </LinearGradient>
          <View style={styles.resumenTextos}>
            <Text style={styles.detalle}>{detalle}</Text>
            {siguiente ? <Text style={styles.siguiente}>{siguiente}</Text> : null}
          </View>
        </View>
      </Appear>
      <Text style={type.label}>{leyenda}</Text>
      <Rejilla
        items={productos}
        columnas={3}
        altoMin={Math.round(54 + OPCION_LINEA * fontScale)}
        altoMax={150}
        render={(id, c, i) => <ItemResultado key={id} id={id} casilla={c} orden={i} acierto={i < r} />}
      />
      <Appear order={3}>
        <PieAcciones principal={{ texto: 'Terminar', icono: 'check', onPress: terminar }} />
      </Appear>
      <Celebration burst={estallido} />
    </>
  );
}

function ItemResultado({ id, casilla, orden, acierto }: { id: FoodId; casilla: Casilla; orden: number; acierto: boolean }) {
  const { dibujo, lineas } = useCasilla(casilla, 72);
  return (
    <Appear order={1 + orden * 0.4}>
      <View
        accessible
        accessibilityLabel={acierto ? `${FOOD_NAME[id]}: lo recordaste` : `${FOOD_NAME[id]}: también estaba`}
        style={[styles.opcion, { width: casilla.ancho, height: casilla.alto }, acierto ? styles.acierto : styles.falto]}
      >
        <FoodIcon id={id} size={dibujo} />
        <Text style={styles.opcionNombre} numberOfLines={lineas} adjustsFontSizeToFit minimumFontScale={0.75}>
          {FOOD_NAME[id]}
        </Text>
        {acierto ? (
          <View style={[styles.marca, { backgroundColor: colors.ok }]}>
            <Icon name="check" size={20} color={colors.paper} fill="transparent" />
          </View>
        ) : null}
      </View>
    </Appear>
  );
}

const styles = StyleSheet.create({
  fase: { flex: 1, gap: space.sm },
  encabezado: { gap: 8 },
  kicker: { ...type.kicker, fontSize: 18, lineHeight: 22 },
  raya: { height: 5, borderRadius: 3 },
  item: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderBottomWidth: 6,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: '#FFFCF6',
  },
  // Deja libre la esquina del número.
  itemEntera: { flexDirection: 'row', gap: space.md, paddingHorizontal: 44 },
  itemFoco: { borderColor: MENTE.color, borderWidth: 3, borderBottomWidth: 6, backgroundColor: MENTE.suave },
  itemNombre: { fontFamily: fonts.display, fontSize: 22, lineHeight: NOMBRE_LINEA, color: colors.ink, textAlign: 'center' },
  itemNombreEntero: { flexShrink: 1 },
  numero: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: MENTE.suave,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeroTexto: { fontFamily: fonts.bold, fontSize: 18, color: MENTE.hondo },
  truco: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  pausa: { flexGrow: 1, gap: space.md, paddingBottom: space.xs },
  monedero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space.lg, backgroundColor: '#FFF8EA' },
  monedas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  moneda: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(14,42,92,0.25)' },
  monedaTexto: { position: 'absolute', fontFamily: fonts.bold, fontSize: 30, color: colors.ink },
  respuestas: { flexDirection: 'row', gap: space.sm },
  respuesta: {
    minHeight: 96,
    borderRadius: radius.md,
    borderBottomWidth: 6,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  respuestaOk: { borderColor: colors.ok, borderWidth: 3, backgroundColor: colors.okSoft },
  respuestaApagada: { opacity: 0.5 },
  respuestaTexto: { fontFamily: fonts.display, fontSize: 34, color: colors.ink },
  cuenta: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.ink, paddingHorizontal: 4 },
  opcion: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderBottomWidth: 6,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  opcionOn: { borderColor: MENTE.hondo, borderWidth: 3, borderBottomWidth: 6, backgroundColor: MENTE.suave },
  opcionNombre: { fontFamily: fonts.display, fontSize: 18, lineHeight: OPCION_LINEA, color: colors.ink, textAlign: 'center' },
  marca: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: MENTE.color,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumen: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2, padding: space.sm, borderRadius: radius.md, backgroundColor: MENTE.suave },
  resumenTextos: { flex: 1, gap: 4 },
  medalla: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  medallaNumero: { fontFamily: fonts.display, fontSize: 28, lineHeight: 31, color: colors.paper },
  medallaDe: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 18, color: colors.paper },
  detalle: { fontFamily: fonts.body, fontSize: 18, lineHeight: 24, color: colors.ink },
  siguiente: { fontFamily: fonts.body, fontSize: 17, lineHeight: 22, color: colors.ink2 },
  acierto: { borderColor: colors.ok, backgroundColor: colors.okSoft },
  falto: { borderStyle: 'dashed', borderColor: '#9AA7BF', backgroundColor: colors.paper2 },
});
