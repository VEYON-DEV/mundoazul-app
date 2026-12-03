/*
 * Encuentra las parejas (Bosque de la Mente): memoria de trabajo visoespacial
 * con tarjetas de productos del mercado. Se basa en:
 * - Estimulación cognitiva con juegos agradables y sin presión de tiempo
 *   (Woods et al., Cochrane 2012; OMS, guía ICOPE 2019).
 * - Entrenamiento cognitivo con juegos en personas mayores (Kueider et al.,
 *   PLoS One 2012) con dificultad adaptable: 4, 6 u 8 parejas según la última
 *   partida (Lampit et al., PLoS Med 2014).
 * - Refuerzo positivo de los logros pequeños y una estrategia verbal cuando
 *   cuesta ("di en voz baja lo que ves y dónde").
 * Sin reloj: solo se cuentan los movimientos para ajustar la próxima partida.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';
import { prefersReducedMotion, success } from '../../../lib/feedback';
import { useVoiceCommands, type VoiceCommand } from '../../../lib/voice';
import { colors, fonts, radius, space } from '../../../theme';
import { Boton } from '../../../ui/adn';
import { Celebration } from '../../../ui/Celebration';
import { Icon } from '../../../ui/icons';
import { FOOD_NAME, FoodIcon, type FoodId } from '../../../ui/illustrations/food';
import { PressableScale } from '../../../ui/motion';
import { useFeedbackAdvance } from '../use-feedback-advance';
import type { ActivityProps } from '../types';
import { barajar, elegir, type Escala, guardarNivel, MENTE, MERCADO, nivelActual, siguienteNivel, useUltimo } from './comun';

type Estado = 'oculta' | 'visible' | 'pareja';

/** 6 parejas para empezar; 8 si le fue muy bien y 4 si le costó. */
const ESCALA: Escala = { pasos: [4, 6, 8], inicial: 6, sube: 85, baja: 55 };

/** Tiempo para mirar dos tarjetas distintas antes de taparlas (o toca otra para seguir). */
const ESPERA_CIERRE = 1500;
const GIRO_MS = 380;
const GAP = 10;
/** Alto de la tarjeta respecto a su ancho: como mucho, la forma de un naipe. */
const PROPORCION_MAX = 1.45;
const MIN_ANCHO = 60;
const MAX_ANCHO = 150;
/** Margen alrededor del tablero para el saltito de las parejas. */
const MARGEN = 6;
/** Una línea del globo de tu personaje: el tablero deja ese lugar por si una frase es más larga. */
const LINEA_GLOBO = 26;

const CONSEJO = 'Un truco: di en voz baja lo que ves y dónde está, por ejemplo: «palta, arriba a la izquierda».';
const EN_LETRAS: Record<number, string> = { 2: 'Dos', 3: 'Tres', 4: 'Cuatro', 5: 'Cinco', 6: 'Seis', 7: 'Siete' };

/** 100 con 1,5 movimientos por pareja o menos; luego baja de a poco hasta 40 (terminar siempre suma). */
function puntaje(movimientos: number, pares: number): number {
  const extra = Math.max(0, movimientos - pares * 1.5);
  return Math.round(Math.max(40, 100 - (extra * 60) / (pares * 2.5)));
}

/** Lo que dice tu personaje en los logros pequeños (o nada). */
function hito(encontradas: number, pares: number, racha: number): string | null {
  if (encontradas === 1) return '¡Tu primera pareja! Así se hace.';
  if (encontradas === pares - 1) return '¡Solo falta una pareja!';
  if (encontradas === Math.ceil(pares / 2)) return 'Ya vas por la mitad. ¡Muy bien!';
  if (racha >= 2) return `¡${EN_LETRAS[racha] ?? racha} seguidas! Qué buena memoria.`;
  return null;
}

/**
 * Columnas y tamaño de tarjeta que mejor llenan el espacio (mínimo 60 de ancho): gana la que deja
 * las tarjetas más grandes. Cada tarjeta es cuadrada o más alta, hasta la forma de un naipe; en un
 * juego de memoria todas deben verse a la vez.
 */
function medir(n: number, w: number, h: number) {
  let mejor = { columnas: 4, ancho: MIN_ANCHO, alto: MIN_ANCHO };
  let encontrado = false;
  // De más a menos columnas: si empatan, menos filas.
  for (const c of [4, 3, 2].filter((c) => n % c === 0)) {
    if (c * MIN_ANCHO + GAP * (c - 1) > w) continue;
    const filas = n / c;
    const porAncho = (w - GAP * (c - 1)) / c;
    const cabe = Math.floor((h - GAP * (filas - 1)) / filas);
    const ancho = Math.max(MIN_ANCHO, Math.floor(Math.min(porAncho, cabe, MAX_ANCHO)));
    const alto = Math.max(ancho, Math.min(Math.floor(ancho * PROPORCION_MAX), cabe));
    if (!encontrado || ancho * alto > mejor.ancho * mejor.alto) mejor = { columnas: c, ancho, alto };
    encontrado = true;
  }
  const filas = Math.ceil(n / mejor.columnas);
  return { ...mejor, desborda: filas * mejor.alto + GAP * (filas - 1) > h };
}

interface Juego {
  estados: Estado[];
  abiertas: number[];
  movimientos: number;
  encontradas: number;
  racha: number;
  fallos: number;
  consejo: boolean;
}

export default function Parejas({ activity, onComplete, say, mostrar, avance }: ActivityProps) {
  const decir = useUltimo(say);
  const mostrarYa = useUltimo(mostrar);
  const [pares] = useState(() => nivelActual(activity.id, ESCALA));
  const [cartas] = useState(() => barajar(elegir(MERCADO, pares).flatMap((id) => [id, id])));

  // El juego vive en una ref: cada toque se resuelve al instante y `tocar` nunca
  // cambia, así solo se vuelven a dibujar las tarjetas que cambian.
  const juego = useRef<Juego>({
    estados: cartas.map((): Estado => 'oculta'),
    abiertas: [],
    movimientos: 0,
    encontradas: 0,
    racha: 0,
    fallos: 0,
    consejo: false,
  });
  const [estados, setEstados] = useState<Estado[]>(() => juego.current.estados);
  const [movimientos, setMovimientos] = useState(0);
  const [encontradas, setEncontradas] = useState(0);
  const [mensaje, setMensaje] = useState('Toca una tarjeta para voltearla.');
  const delivering = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [fin, setFin] = useState<{ score: number; proximo: number } | null>(null);
  const [estallido, setEstallido] = useState(0);
  const cierre = useRef<ReturnType<typeof setTimeout> | null>(null);
  const final = useRef<ReturnType<typeof setTimeout> | null>(null);
  // La partida terminada, lista para guardarse aunque salgas durante el festejo.
  const terminada = useRef<{ score: number; data: { movimientos: number; parejas: number } } | null>(null);
  const completar = useRef(onComplete);
  completar.current = onComplete;

  useEffect(() => {
    decir.current(activity.intro);
    return () => {
      if (cierre.current) clearTimeout(cierre.current);
      if (final.current) clearTimeout(final.current);
      // Encontraste todas y saliste antes de que termine el festejo: igual queda hecha.
      if (terminada.current && !delivering.current) {
        delivering.current = true;
        void Promise.resolve(completar.current(terminada.current)).catch(() => false);
      }
    };
  }, []);

  // Las parejas encontradas van en el anillo de la cápsula de arriba.
  useEffect(() => {
    avance?.({ hecho: encontradas, total: pares });
  }, [avance, encontradas, pares]);

  const pintar = useCallback((sig: Estado[]) => {
    juego.current.estados = sig;
    setEstados(sig);
  }, []);

  /** Tapa las dos tarjetas distintas que quedaron a la vista. */
  const taparAbiertas = useCallback(() => {
    const j = juego.current;
    if (cierre.current) clearTimeout(cierre.current);
    cierre.current = null;
    if (!j.abiertas.length) return;
    const sig = j.estados.slice();
    for (const i of j.abiertas) if (sig[i] === 'visible') sig[i] = 'oculta';
    j.abiertas = [];
    pintar(sig);
  }, [pintar]);

  const tocar = useCallback(
    (i: number) => {
      const j = juego.current;
      if (j.encontradas === pares || j.estados[i] !== 'oculta') return;
      // Si dos distintas siguen a la vista, se tapan ya y se sigue jugando.
      if (j.abiertas.length === 2) taparAbiertas();
      const sig = j.estados.slice();
      sig[i] = 'visible';
      j.abiertas = [...j.abiertas, i];
      if (j.abiertas.length === 1) {
        pintar(sig);
        setMensaje('Ahora toca otra tarjeta.');
        return;
      }

      // Segunda tarjeta: cuenta un movimiento.
      j.movimientos += 1;
      setMovimientos(j.movimientos);
      const [a, b] = j.abiertas as [number, number];
      if (cartas[a] !== cartas[b]) {
        j.racha = 0;
        j.fallos += 1;
        pintar(sig);
        setMensaje('No son iguales. Fíjate dónde están.');
        if (j.fallos >= 5 && !j.consejo) {
          j.consejo = true;
          decir.current(CONSEJO);
        }
        cierre.current = setTimeout(() => {
          taparAbiertas();
          setMensaje('Toca una tarjeta.');
        }, ESPERA_CIERRE);
        return;
      }

      sig[a] = 'pareja';
      sig[b] = 'pareja';
      j.abiertas = [];
      j.encontradas += 1;
      j.racha += 1;
      j.fallos = 0;
      pintar(sig);
      setEncontradas(j.encontradas);
      success();

      if (j.encontradas < pares) {
        const logro = hito(j.encontradas, pares, j.racha);
        setMensaje(logro ?? '¡Pareja encontrada! Se queda a la vista.');
        if (logro) decir.current(logro);
        return;
      }

      // Todas las parejas: se celebra cuando termina el último giro.
      const score = puntaje(j.movimientos, pares);
      const proximo = siguienteNivel(pares, score, ESCALA);
      guardarNivel(activity.id, proximo);
      terminada.current = { score, data: { movimientos: j.movimientos, parejas: pares } };
      setMensaje('¡Encontraste todas las parejas!');
      // El globo cambia ya, sin esperar al festejo: «Solo falta una» quedaría desactualizado.
      mostrarYa.current?.('¡Encontraste todas las parejas!');
      final.current = setTimeout(
        () => {
          setFin({ score, proximo });
          setEstallido(1);
          success();
        },
        prefersReducedMotion() ? 200 : 900,
      );
    },
    [activity.id, cartas, decir, pares, pintar, taparAbiertas],
  );

  const terminar = useCallback(async () => {
    if (!fin || delivering.current) return;
    delivering.current = true;
    const accepted = await Promise.resolve(onComplete({ score: fin.score, data: { movimientos, parejas: pares } })).catch(() => false);
    if (accepted === false) { delivering.current = false; setSaveFailed(true); }
  }, [fin, movimientos, onComplete, pares]);

  const despues = !fin ? '' :
    fin.proximo > pares ? ' La próxima vez habrá más tarjetas.' :
    fin.proximo < pares ? ' La próxima vez habrá menos tarjetas, para jugar con calma.' : '';
  const cuenta = `${movimientos} ${movimientos === 1 ? 'movimiento' : 'movimientos'}`;
  // La voz dice la frase completa; el globo, la corta, para que no crezca y mueva el tablero.
  const decirFinal = (texto: string) => {
    const oido = say(texto);
    mostrar?.(`¡Lo lograste! ${pares} parejas en ${cuenta}.`);
    return oido;
  };
  useFeedbackAdvance({
    line: fin ? `¡Lo lograste! Encontraste las ${pares} parejas en ${movimientos} movimientos.${despues}` : '',
    minimumMs: 6000,
    onAdvance: () => { void terminar(); },
    say: decirFinal,
    paused: saveFailed,
  });

  /*
   * Tamaño de las tarjetas según el espacio que deja el contenedor. Se mide al empezar, dejando
   * lugar para una línea más del globo; desde la primera jugada el tablero queda quieto y solo se
   * achica si de verdad deja de caber. Va pegado abajo: si el globo crece o se acorta, no se mueve.
   */
  const { fontScale } = useWindowDimensions();
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const medida = useMemo(() => (area ? medir(cartas.length, area.w - MARGEN * 2, area.h - MARGEN * 2) : null), [area, cartas.length]);
  const medirArea = (width: number, height: number) =>
    setArea((a) => {
      const empezo = juego.current.movimientos > 0 || juego.current.abiertas.length > 0;
      if (a && a.w === width && empezo) return height >= a.h ? a : { w: width, h: height };
      const h = height - Math.ceil(LINEA_GLOBO * fontScale);
      return a && a.w === width && a.h === h ? a : { w: width, h };
    });

  const comandos = useMemo<VoiceCommand[]>(
    () =>
      fin
        ? [{ phrases: ['terminar', 'listo', 'seguir', 'guardar avance'], label: 'Guardar avance', run: () => void terminar() }]
        : [
          { phrases: ['repetir', 'instrucciones', 'como se juega', 'ayuda'], label: 'Repetir instrucciones', run: () => decir.current(activity.intro) },
          ...(medida ? cartas.flatMap((_, i): VoiceCommand[] => {
            if (estados[i] !== 'oculta') return [];
            const row = Math.floor(i / medida.columnas) + 1;
            const col = (i % medida.columnas) + 1;
            const label = `fila ${row}, columna ${col}`;
            const phrases = [`fila ${row} columna ${col}`, `fila ${EN_LETRAS[row]?.toLowerCase() ?? (row === 1 ? 'uno' : row)} columna ${EN_LETRAS[col]?.toLowerCase() ?? (col === 1 ? 'uno' : col)}`];
            return [{ phrases, label, accepts: (text) => phrases.includes(text.replace(/^voltea /, '')), run: () => tocar(i) }];
          }) : []),
        ],
    [activity.intro, cartas, decir, estados, fin, medida, terminar, tocar],
  );
  useVoiceCommands(comandos);

  const frase = !fin ? '' : fin.score >= 85 ? 'Una memoria muy despierta.' : fin.score >= 55 ? 'Buen trabajo de memoria.' : 'Cada partida entrena tu memoria.';

  return (
    <View style={styles.root}>
      {/* Las parejas van en la cápsula y el ánimo en el globo: aquí solo los movimientos. Al
          terminar, en este mismo lugar aparece el elogio, así no tapa ni mueve el tablero.
          Quien usa lector de pantalla oye también lo que pasa con cada jugada. */}
      <View style={styles.cabeza}>
        {fin ? (
          <Animated.View
            key="fin"
            entering={FadeIn.duration(300)}
            accessible
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${frase} ${cuenta}.`}
            style={styles.elogio}
          >
            <Icon name="corazon" size={26} color={MENTE.hondo} />
            <Text style={[styles.cabezaTexto, styles.elogioTexto]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {frase}
            </Text>
          </Animated.View>
        ) : (
          <Text style={styles.cabezaTexto} accessibilityLiveRegion="polite" accessibilityLabel={`${cuenta}. ${mensaje}`}>
            {cuenta}
          </Text>
        )}
      </View>

      <View style={styles.area} onLayout={(e) => medirArea(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}>
        {medida ? (
          <ScrollView contentContainerStyle={styles.tablero} scrollEnabled={medida.desborda} showsVerticalScrollIndicator={false}>
            <View style={[styles.rejilla, { width: medida.columnas * medida.ancho + GAP * (medida.columnas - 1) }]}>
              {cartas.map((id, i) => (
                <Carta
                  key={i}
                  indice={i}
                  id={id}
                  estado={estados[i]!}
                  ancho={medida.ancho}
                  alto={medida.alto}
                  etiqueta={`fila ${Math.floor(i / medida.columnas) + 1}, columna ${(i % medida.columnas) + 1}`}
                  onToca={tocar}
                />
              ))}
            </View>
          </ScrollView>
        ) : null}
      </View>

      {saveFailed ? <Boton texto="Guardar avance" icono="check" onPress={() => void terminar()} /> : null}
      <Celebration burst={estallido} />
    </View>
  );
}

/* ---------- Tarjeta ---------- */

const Carta = memo(function Carta({
  indice,
  id,
  estado,
  ancho,
  alto,
  etiqueta,
  onToca,
}: {
  indice: number;
  id: FoodId;
  estado: Estado;
  ancho: number;
  alto: number;
  etiqueta: string;
  onToca: (i: number) => void;
}) {
  const reducir = prefersReducedMotion();
  // giro: 0 = boca abajo, 180 = boca arriba.
  const giro = useSharedValue(estado === 'oculta' ? 0 : 180);
  // Saltito de la pareja: va de 0 a 1 y la tarjeta crece y vuelve justo a su tamaño.
  const salto = useSharedValue(estado === 'pareja' ? 1 : 0);
  const previo = useRef(estado);

  useEffect(() => {
    if (previo.current === estado) return;
    previo.current = estado;
    const destino = estado === 'oculta' ? 0 : 180;
    giro.value = reducir ? destino : withTiming(destino, { duration: GIRO_MS, easing: Easing.out(Easing.cubic) });
    // Primero termina de girar la segunda tarjeta; luego saltan las dos.
    if (estado === 'pareja' && !reducir) salto.value = withDelay(GIRO_MS, withTiming(1, { duration: 420 }));
  }, [estado, giro, reducir, salto]);

  const caja = useAnimatedStyle(() => ({
    // Se levanta un poquito a mitad del giro y del saltito; quieta, mide lo mismo que las demás.
    transform: [{ scale: (1 + 0.06 * Math.sin(salto.value * Math.PI)) * (1 + 0.06 * Math.sin((giro.value * Math.PI) / 180)) }],
  }));
  const dorso = useAnimatedStyle(() => ({
    opacity: giro.value < 90 ? 1 : 0,
    transform: [{ perspective: 900 }, { rotateY: `${giro.value}deg` }],
  }));
  const cara = useAnimatedStyle(() => ({
    opacity: giro.value >= 90 ? 1 : 0,
    transform: [{ perspective: 900 }, { rotateY: `${giro.value - 180}deg` }],
  }));

  const nombre = FOOD_NAME[id];
  const conNombre = ancho >= 96;
  const label = estado === 'oculta' ? `Tarjeta boca abajo, ${etiqueta}` : estado === 'pareja' ? `${nombre}, pareja encontrada` : `${nombre}, ${etiqueta}`;

  return (
    <Animated.View
      entering={reducir ? FadeIn.delay(indice * 30) : ZoomIn.delay(indice * 45).springify().damping(14)}
      style={{ width: ancho, height: alto }}
    >
      <PressableScale
        scaleTo={0.94}
        disabled={estado !== 'oculta'}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={estado === 'oculta' ? 'Toca para voltearla' : undefined}
        accessibilityState={{ disabled: estado !== 'oculta' }}
        onPress={() => onToca(indice)}
        style={styles.llenar}
      >
        <Animated.View style={[styles.llenar, caja]}>
          <Animated.View style={[styles.lado, styles.dorso, dorso]}>
            <LinearGradient colors={['#A890F8', MENTE.color, '#6847D6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={styles.dorsoMarco} />
            <Icon name="hoja" size={Math.round(ancho * 0.42)} color={colors.paper} fill="rgba(255,255,255,0.28)" />
          </Animated.View>
          <Animated.View style={[styles.lado, styles.cara, estado === 'pareja' && styles.caraPareja, cara]}>
            <FoodIcon id={id} size={Math.round(conNombre ? Math.min(ancho * 0.62, alto * 0.55) : Math.min(ancho * 0.72, alto * 0.72))} />
            {conNombre ? (
              <Text style={styles.nombre} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                {nombre.split(' ')[0]}
              </Text>
            ) : null}
            {estado === 'pareja' ? (
              <View style={styles.sello}>
                <Icon name="check" size={18} color={colors.paper} fill="transparent" />
              </View>
            ) : null}
          </Animated.View>
        </Animated.View>
      </PressableScale>
    </Animated.View>
  );
});

const VERDE = '#2E9E5B';

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.sm },
  // El mismo alto con los movimientos y con el elogio del final.
  cabeza: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 4 },
  cabezaTexto: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.ink },
  elogio: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  elogioTexto: { flexShrink: 1, color: MENTE.hondo },
  // El tablero llega casi al borde de la tarjeta blanca para que las cartas sean más grandes.
  area: { flex: 1, marginHorizontal: -10 },
  tablero: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-end', padding: MARGEN },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  llenar: { flex: 1 },
  lado: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
  },
  dorsoMarco: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    bottom: 6,
    borderRadius: radius.md - 6,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  // ADN: cartas gruesas de juego de mesa, con su canto de abajo.
  dorso: { borderBottomWidth: 6, borderBottomColor: MENTE.hondo },
  cara: { backgroundColor: '#FFFCF6', borderWidth: 2, borderColor: MENTE.borde, borderBottomWidth: 6, gap: 2, paddingHorizontal: 4 },
  caraPareja: { borderColor: VERDE, borderWidth: 3, borderBottomWidth: 6, backgroundColor: '#F1FBF4' },
  nombre: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22, color: colors.ink, textAlign: 'center' },
  sello: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: VERDE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
