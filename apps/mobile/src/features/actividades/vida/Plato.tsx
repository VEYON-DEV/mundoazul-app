import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { prefersReducedMotion, success, tap } from '../../../lib/feedback';
import { normalize } from '../../../lib/voice/commands';
import { useVoiceCommands, type VoiceCommand } from '../../../lib/voice';
import { colors, fonts, radius, shadow } from '../../../theme';
import { Celebration } from '../../../ui/Celebration';
import { Icon } from '../../../ui/icons';
import { FOOD_NAME, FoodIcon, type FoodId } from '../../../ui/illustrations/food';
import { Card } from '../../../ui/kit';
import { PressableScale } from '../../../ui/motion';
import { enumerar } from '../../../lib/texto';
import type { ActivityProps } from '../types';
import { VIDA } from './comun';

/*
 * Plato saludable (Jardín de la Vida): se arma un almuerzo tocando alimentos
 * peruanos, que vuelan a su lugar en el plato. La mitad del plato son
 * verduras, un cuarto proteína y un cuarto cereales o tubérculos, con fruta y
 * agua al lado. Gaseosa, frituras y dulces no entran: "mejor de vez en cuando".
 * Junto al plato, cada grupo se marca con check cuando ya está; la cápsula de
 * arriba cuenta los grupos listos («3/5»).
 *
 * Referencias (orientación general, no indicación médica):
 * - MINSA / INS-CENAN, "Guías alimentarias para la población peruana" (2019):
 *   preferir alimentos naturales, comer verduras y frutas todos los días,
 *   incluir menestras y pescado, tomar agua y evitar bebidas azucaradas.
 * - Harvard T.H. Chan School of Public Health, "Healthy Eating Plate" (2011):
 *   ½ verduras y frutas, ¼ proteína saludable, ¼ granos enteros, agua.
 */

type Zona = 'verduras' | 'proteinas' | 'cereales' | 'fruta' | 'agua';
type Grupo = Zona | 'evitar';
type Plato = Record<Zona, FoodId[]>;

/** Mezclados a propósito: elegir bien es parte del juego. */
const COMIDAS: { id: FoodId; grupo: Grupo }[] = [
  { id: 'lechuga', grupo: 'verduras' },
  { id: 'pollo', grupo: 'proteinas' },
  { id: 'arroz', grupo: 'cereales' },
  { id: 'gaseosa', grupo: 'evitar' },
  { id: 'tomate', grupo: 'verduras' },
  { id: 'papa', grupo: 'cereales' },
  { id: 'pescado', grupo: 'proteinas' },
  { id: 'fruta', grupo: 'fruta' },
  { id: 'frituras', grupo: 'evitar' },
  { id: 'brocoli', grupo: 'verduras' },
  { id: 'quinua', grupo: 'cereales' },
  { id: 'huevos', grupo: 'proteinas' },
  { id: 'agua', grupo: 'agua' },
  { id: 'zanahoria', grupo: 'verduras' },
  { id: 'camote', grupo: 'cereales' },
  { id: 'dulces', grupo: 'evitar' },
  { id: 'menestras', grupo: 'proteinas' },
  { id: 'choclo', grupo: 'cereales' },
];
const GRUPO = Object.fromEntries(COMIDAS.map((c) => [c.id, c.grupo])) as Partial<Record<FoodId, Grupo>>;

/** Cuánto entra en cada parte y cuánto hace falta para que esté balanceado. */
const CUPO: Record<Zona, number> = { verduras: 3, proteinas: 2, cereales: 2, fruta: 1, agua: 1 };
const META: Record<Zona, number> = { verduras: 2, proteinas: 1, cereales: 1, fruta: 1, agua: 1 };

const DE_VEZ_EN_CUANDO: Partial<Record<FoodId, string>> = {
  gaseosa: 'La gaseosa tiene mucha azúcar: mejor de vez en cuando. Para acompañar tu almuerzo, el agua es lo mejor.',
  frituras: 'Las frituras tienen mucha grasa: mejor de vez en cuando. Prefiere sancochado, al horno o a la plancha.',
  dulces: 'Los dulces, mejor de vez en cuando. De postre, una fruta te hace mejor.',
};
/** Lo que queda escrito en el globo cuando lo dicho en voz alta es largo. */
const EN_EL_GLOBO: Partial<Record<FoodId, string>> = {
  gaseosa: 'La gaseosa, mejor de vez en cuando. El agua es lo mejor.',
  frituras: 'Las frituras, mejor de vez en cuando. Prefiere sancochado o al horno.',
};
const LLENO: Record<Zona, string> = {
  verduras: '¡Tu mitad de verduras ya está llena! Muy bien.',
  proteinas: 'Con una o dos proteínas es suficiente.',
  cereales: 'Con uno o dos de este grupo basta. Así queda espacio para las verduras.',
  fruta: 'Ya tienes tu fruta. Si quieres cambiarla, tócala en el plato.',
  agua: 'Ya tienes tu vaso de agua.',
};

const VACIO: Plato = { verduras: [], proteinas: [], cereales: [], fruta: [], agua: [] };
const balanceado = (p: Plato) => (Object.keys(META) as Zona[]).every((z) => p[z].length >= META[z]);

function faltan(p: Plato): string[] {
  const out: string[] = [];
  const v = META.verduras - p.verduras.length;
  if (v > 0) out.push(v === 1 ? '1 verdura más' : `${v} verduras`);
  if (p.proteinas.length === 0) out.push('una proteína');
  if (p.cereales.length === 0) out.push('un cereal o tubérculo');
  if (p.fruta.length === 0) out.push('una fruta');
  if (p.agua.length === 0) out.push('agua');
  return out;
}

/** Lo que lleva el plato, en el orden de la lista que va a su lado. */
const GRUPOS: { z: Zona; nombre: string; tono: string }[] = [
  { z: 'verduras', nombre: '2 verduras', tono: '#2B6A1E' },
  { z: 'proteinas', nombre: 'Proteína', tono: '#9A3412' },
  { z: 'cereales', nombre: 'Cereal', tono: '#7A4E00' },
  { z: 'fruta', nombre: 'Fruta', tono: '#D9A93F' },
  { z: 'agua', nombre: 'Agua', tono: '#4DB2EA' },
];
const completo = (p: Plato, z: Zona) => p[z].length >= META[z];

/* ---------- Geometría de la mesa ---------- */

interface Medidas {
  /** Ancho de la mesa. */
  W: number;
  /** Diámetro del plato. */
  P: number;
  /** Tamaño de cada alimento servido. */
  S: number;
  /** Alto de la mesa: un renglón por grupo. */
  H: number;
  /** Alto de cada renglón de la lista. */
  R: number;
}

/** Alto de un renglón de la lista; crece con la letra grande. */
const renglon = (fontScale: number) => Math.round(23 * Math.max(1, fontScale));

function medir(W: number, fontScale: number): Medidas {
  const R = renglon(fontScale);
  const H = R * GRUPOS.length;
  // Un plato chico, del alto de la lista, para que los alimentos quepan sin bajar.
  const P = Math.round(Math.min(H, W * 0.42));
  return { W, P, S: Math.round(Math.min(R, P * 0.22)), H, R };
}

/** Lugares en el plato (fracciones del diámetro): la mitad izquierda y dos cuartos. */
const LUGARES: Record<'verduras' | 'proteinas' | 'cereales', [number, number][]> = {
  verduras: [
    [0.3, 0.29],
    [0.19, 0.53],
    [0.31, 0.76],
  ],
  proteinas: [
    [0.64, 0.27],
    [0.81, 0.39],
  ],
  cereales: [
    [0.81, 0.61],
    [0.64, 0.73],
  ],
};

function centro(z: Zona, i: number, m: Medidas): { x: number; y: number } {
  // La fruta y el agua van al final de su renglón en la lista.
  if (z === 'fruta' || z === 'agua') {
    const fila = GRUPOS.findIndex((g) => g.z === z);
    return { x: m.W - m.S / 2 - 4, y: (fila + 0.5) * m.R };
  }
  const [fx, fy] = LUGARES[z][Math.min(i, LUGARES[z].length - 1)]!;
  return { x: fx * m.P, y: (m.H - m.P) / 2 + fy * m.P };
}

/* ---------- Geometría de la bandeja ---------- */

const COLUMNAS = 4;
const FILAS = Math.ceil(COMIDAS.length / COLUMNAS);
const HUECO = 6;
/** Bordes y rellenos de una ficha, de arriba abajo. */
const ROPA = 10;
/** Aire debajo para que la sombra de la última fila no se corte. */
const PIE = 4;

/* ---------- Pantalla ---------- */

interface VueloData {
  key: number;
  id: FoodId;
  de: { x: number; y: number };
  a: { x: number; y: number };
  s0: number;
  s1: number;
}

type Caja = { x: number; y: number; w: number; h: number };
const cajaDe = (v: ViewInstance | null | undefined) =>
  new Promise<Caja | null>((res) => (v ? v.measureInWindow((x, y, w, h) => res({ x, y, w, h })) : res(null)));

export default function PlatoSaludable({ onComplete, say, mostrar, avance }: ActivityProps) {
  const { fontScale } = useWindowDimensions();
  const [plato, setPlato] = useState<Plato>(VACIO);
  const platoRef = useRef<Plato>(VACIO);
  const [volando, setVolando] = useState<FoodId[]>([]);
  const [vuelos, setVuelos] = useState<VueloData[]>([]);
  const [anchoMesa, setAnchoMesa] = useState(0);
  const [anchoBandeja, setAnchoBandeja] = useState(0);
  const [altoBandeja, setAltoBandeja] = useState(0);
  const [sacudida, setSacudida] = useState<{ id: FoodId; n: number } | null>(null);
  const [burst, setBurst] = useState(0);
  const raiz = useRef<ViewInstance>(null);
  const mesa = useRef<ViewInstance>(null);
  const fichas = useRef(new Map<FoodId, ViewInstance>());
  const fallos = useRef(0);
  const excesos = useRef(0);
  const hecho = useRef(false);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const m = anchoMesa > 0 ? medir(anchoMesa, fontScale) : null;
  // Las filas de alimentos llenan lo que queda de la tarjeta; con letra grande, se desliza.
  const anchoFicha = anchoBandeja > 0 ? Math.floor((anchoBandeja - HUECO * (COLUMNAS - 1)) / COLUMNAS) : 0;
  const altoFicha = altoBandeja > 0 ? Math.floor((altoBandeja - PIE - HUECO * (FILAS - 1)) / FILAS) : 0;
  const icono = Math.max(24, Math.min(Math.round(anchoFicha * 0.6), altoFicha - Math.ceil(19 * fontScale) - ROPA));

  const actualizar = (f: (p: Plato) => Plato) => {
    platoRef.current = f(platoRef.current);
    setPlato(platoRef.current);
  };

  // Tu personaje lo dice; si es largo, en el globo queda la versión corta.
  const avisar = (texto: string, corto?: string) => {
    say(texto);
    if (corto) mostrar?.(corto);
  };

  const aterrizar = useCallback((id: FoodId, key: number) => {
    tap();
    setVolando((v) => v.filter((x) => x !== id));
    setVuelos((v) => v.filter((x) => x.key !== key));
  }, []);

  const quitar = (id: FoodId) => {
    if (hecho.current) return;
    actualizar((p) => {
      const z = GRUPO[id] as Zona;
      return { ...p, [z]: p[z].filter((x) => x !== id) };
    });
  };

  const elegir = async (id: FoodId) => {
    if (hecho.current) return;
    const grupo = GRUPO[id]!;
    if (grupo === 'evitar') {
      fallos.current += 1;
      setSacudida((s) => ({ id, n: (s?.n ?? 0) + 1 }));
      return avisar(DE_VEZ_EN_CUANDO[id]!, EN_EL_GLOBO[id]);
    }
    if (platoRef.current[grupo].includes(id)) return quitar(id);
    if (platoRef.current[grupo].length >= CUPO[grupo]) {
      excesos.current += 1;
      return avisar(LLENO[grupo]);
    }

    const lugar = platoRef.current[grupo].length;
    actualizar((p) => ({ ...p, [grupo]: [...p[grupo], id] }));
    if (prefersReducedMotion() || !m) return;

    // Vuela desde su ficha hasta su lugar en el plato.
    setVolando((v) => [...v, id]);
    const [r, f, me] = await Promise.all([cajaDe(raiz.current), cajaDe(fichas.current.get(id)), cajaDe(mesa.current)]);
    const key = ++seq.current;
    if (!r || !f || !me) return aterrizar(id, key);
    // Se mide el dibujo de la ficha (no la ficha entera) para que despegue justo de ahí.
    const c = centro(grupo, lugar, m);
    setVuelos((v) => [
      ...v,
      { key, id, de: { x: f.x - r.x + f.w / 2, y: f.y - r.y + f.h / 2 }, a: { x: me.x - r.x + c.x, y: me.y - r.y + c.y }, s0: f.w, s1: m.S },
    ]);
  };

  // Plato balanceado (y ya sin nada en el aire): celebración y fin.
  useEffect(() => {
    if (hecho.current || volando.length > 0 || !balanceado(plato)) return;
    hecho.current = true;
    success();
    setBurst((b) => b + 1);
    say('¡Muy bien! Tu plato está balanceado: la mitad de verduras, un cuarto de proteína, un cuarto de cereales o tubérculos, con fruta y agua.');
    mostrar?.('¡Muy bien! Tu plato está balanceado.');
    const score = Math.max(50, 100 - fallos.current * 10 - excesos.current * 5);
    timer.current = setTimeout(() => onComplete({ score, data: { equilibrado: true } }), prefersReducedMotion() ? 1500 : 3000);
  }, [mostrar, onComplete, plato, say, volando]);

  // La cápsula de arriba cuenta los grupos que ya están en el plato.
  const listos = GRUPOS.filter((g) => completo(plato, g.z)).length;
  useEffect(() => {
    avance?.({ hecho: listos, total: GRUPOS.length });
  }, [avance, listos]);

  const falta = faltan(plato);
  const estado = falta.length === 0 ? '¡Plato balanceado!' : `Te falta: ${enumerar(falta)}.`;

  const foodCommands = COMIDAS.flatMap(({ id }): VoiceCommand[] => {
    const name = FOOD_NAME[id];
    const spokenName = normalize(name);
    const add = [`pon ${spokenName}`, `sirve ${spokenName}`, `agrega ${spokenName}`];
    const commands: VoiceCommand[] = [{ phrases: add, label: `Servir ${name}`, accepts: (text) => add.includes(text), run: () => void elegir(id) }];
    if (Object.values(plato).some((foods) => foods.includes(id))) {
      const remove = `quita ${spokenName}`;
      commands.push({ phrases: [remove], label: `Quitar ${name}`, accepts: (text) => text === remove, run: () => quitar(id) });
    }
    return commands;
  });
  useVoiceCommands([
    { phrases: ['listo', 'terminé', 'qué me falta'], label: 'Qué me falta', run: () => { if (falta.length) void say(estado); } },
    { phrases: ['empezar de nuevo', 'vaciar el plato'], label: 'Vaciar el plato', run: () => { if (!hecho.current) actualizar(() => VACIO); } },
    ...(hecho.current ? [] : foodCommands),
  ]);

  return (
    <View ref={raiz} collapsable={false} style={{ flex: 1 }}>
      <Card style={styles.mesaCard}>
        <View ref={mesa} collapsable={false} onLayout={(e) => setAnchoMesa(e.nativeEvent.layout.width)}>
          {m ? <Mesa m={m} plato={plato} volando={volando} estado={estado} onQuitar={quitar} /> : <View style={{ height: renglon(fontScale) * GRUPOS.length }} />}
        </View>
      </Card>

      <ScrollView
        style={styles.bandejaVista}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => {
          // Se mide una sola vez: si el globo crece o se achica, los alimentos no cambian de tamaño.
          const h = e.nativeEvent.layout.height;
          setAltoBandeja((a) => (a > 0 ? a : h));
        }}
      >
        <View onLayout={(e) => setAnchoBandeja(e.nativeEvent.layout.width)} style={styles.bandeja}>
          {anchoFicha > 0 && altoFicha > 0
            ? COMIDAS.map(({ id, grupo }) => (
                <Ficha
                  key={id}
                  id={id}
                  ancho={anchoFicha}
                  alto={altoFicha}
                  icono={icono}
                  servida={grupo !== 'evitar' && plato[grupo].includes(id)}
                  sacude={sacudida?.id === id ? sacudida.n : 0}
                  registrar={(v) => {
                    if (v) fichas.current.set(id, v);
                    else fichas.current.delete(id);
                  }}
                  onPress={() => void elegir(id)}
                />
              ))
            : null}
        </View>
      </ScrollView>
      <Text style={styles.fuente} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        Según las Guías alimentarias para la población peruana (MINSA).
      </Text>

      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {vuelos.map((v) => (
          <Vuelo key={v.key} v={v} onLlega={aterrizar} />
        ))}
      </View>
      <Celebration burst={burst} />
    </View>
  );
}

/* ---------- La mesa: el plato y, a su lado, lo que lleva ---------- */

function Mesa({ m, plato, volando, estado, onQuitar }: { m: Medidas; plato: Plato; volando: FoodId[]; estado: string; onQuitar: (id: FoodId) => void }) {
  const marca = m.R - 5;
  return (
    <View style={{ width: m.W, height: m.H }}>
      <PlatoDibujo size={m.P} top={(m.H - m.P) / 2} />

      {/* Lo que va en el plato: con check lo que ya está, con un círculo vacío lo que falta. */}
      <View style={[styles.lista, { left: m.P + 12 }]} accessible accessibilityLiveRegion="polite" accessibilityLabel={estado}>
        {GRUPOS.map((g) => {
          const listo = completo(plato, g.z);
          return (
            <View key={g.z} style={[styles.grupo, { height: m.R }]}>
              {listo ? (
                <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.marca, styles.marcaLista, { width: marca, height: marca }]}>
                  <Icon name="check" size={marca - 4} color={colors.paper} />
                </Animated.View>
              ) : (
                <View style={[styles.marca, { width: marca, height: marca, borderColor: g.tono }]} />
              )}
              <Text style={[styles.grupoTexto, listo && styles.grupoListo]} numberOfLines={1}>
                {g.nombre}
              </Text>
            </View>
          );
        })}
      </View>

      {/* El lugar de la fruta y del agua, al final de su renglón, mientras no llegan. */}
      {GRUPOS.filter((g) => (g.z === 'fruta' || g.z === 'agua') && plato[g.z].every((id) => volando.includes(id))).map((g) => {
        const c = centro(g.z, 0, m);
        return (
          <View key={g.z} pointerEvents="none" style={{ position: 'absolute', left: c.x - m.S / 2, top: c.y - m.S / 2 }}>
            <Svg width={m.S} height={m.S} viewBox="0 0 100 100">
              <Circle cx={50} cy={50} r={44} fill={g.z === 'fruta' ? '#FFF4DE' : '#E5F4FD'} stroke={g.tono} strokeWidth={6} strokeDasharray="12 9" />
            </Svg>
          </View>
        );
      })}

      {(Object.keys(plato) as Zona[]).flatMap((z) =>
        plato[z].map((id, i) => {
          if (volando.includes(id)) return null;
          const c = centro(z, i, m);
          return (
            <Animated.View
              key={id}
              entering={ZoomIn.springify().damping(9).stiffness(180)}
              exiting={ZoomOut.duration(180)}
              layout={LinearTransition.springify().damping(16)}
              style={{ position: 'absolute', left: c.x - m.S / 2, top: c.y - m.S / 2 }}
            >
              <PressableScale
                scaleTo={0.88}
                accessibilityRole="button"
                accessibilityLabel={`${FOOD_NAME[id]} en tu plato. Toca para quitarlo.`}
                onPress={() => onQuitar(id)}
                hitSlop={Math.max(6, Math.ceil((48 - m.S) / 2))}
                style={{ width: m.S, height: m.S }}
              >
                <FoodIcon id={id} size={m.S} />
              </PressableScale>
            </Animated.View>
          );
        }),
      )}
    </View>
  );
}

/** Plato visto desde arriba: mitad verde (verduras), cuarto rosado (proteína) y cuarto dorado (cereales). */
function PlatoDibujo({ size, top }: { size: number; top: number }) {
  return (
    <View style={{ position: 'absolute', left: 0, top }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={51.5} r={48} fill="rgba(14,42,92,0.10)" />
        <Circle cx={50} cy={50} r={48} fill="#FFFFFF" stroke="#D5DEEB" strokeWidth={1.2} />
        <Path d="M50 7 A43 43 0 0 0 50 93 Z" fill="#E1F3D3" />
        <Path d="M50 50 L50 7 A43 43 0 0 1 93 50 Z" fill="#FBE0D8" />
        <Path d="M50 50 L93 50 A43 43 0 0 1 50 93 Z" fill="#FCEDC8" />
        <Path d="M50 7 V93 M50 50 H93" stroke="#FFFFFF" strokeWidth={2.2} />
        <Circle cx={50} cy={50} r={43} fill="none" stroke="#E3E9F2" strokeWidth={1.2} />
      </Svg>
    </View>
  );
}

/* ---------- Ficha de la bandeja ---------- */

function Ficha({
  id,
  ancho,
  alto,
  icono,
  servida,
  sacude,
  registrar,
  onPress,
}: {
  id: FoodId;
  ancho: number;
  alto: number;
  icono: number;
  servida: boolean;
  sacude: number;
  registrar: (v: ViewInstance | null) => void;
  onPress: () => void;
}) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (!sacude || prefersReducedMotion()) return;
    x.value = withSequence(
      withTiming(-10, { duration: 60 }),
      withTiming(10, { duration: 60 }),
      withTiming(-7, { duration: 60 }),
      withTiming(7, { duration: 60 }),
      withSpring(0),
    );
  }, [sacude, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const nombre = FOOD_NAME[id];
  return (
    <Animated.View style={st}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={servida ? `${nombre}, ya está en tu plato. Toca para quitarlo.` : nombre}
        accessibilityState={{ selected: servida }}
        onPress={onPress}
        style={[styles.ficha, shadow.soft, { width: ancho, minHeight: alto }, servida && styles.fichaServida]}
      >
        <View ref={registrar} collapsable={false}>
          <FoodIcon id={id} size={icono} />
        </View>
        <Text style={styles.fichaText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {nombre}
        </Text>
        {servida ? (
          <Animated.View entering={ZoomIn.springify().damping(12)} style={styles.fichaCheck}>
            <Icon name="check" size={15} color={colors.paper} />
          </Animated.View>
        ) : null}
      </PressableScale>
    </Animated.View>
  );
}

/* ---------- El alimento en el aire ---------- */

function Vuelo({ v, onLlega }: { v: VueloData; onLlega: (id: FoodId, key: number) => void }) {
  const t = useSharedValue(0);
  const arco = Math.min(140, Math.hypot(v.a.x - v.de.x, v.a.y - v.de.y) * 0.35);
  useEffect(() => {
    t.value = withTiming(1, { duration: 640, easing: Easing.inOut(Easing.cubic) }, (fin) => {
      if (fin) scheduleOnRN(onLlega, v.id, v.key);
    });
  }, [onLlega, t, v]);
  const style = useAnimatedStyle(() => {
    const p = t.value;
    return {
      transform: [
        { translateX: v.de.x + (v.a.x - v.de.x) * p - v.s0 / 2 },
        { translateY: v.de.y + (v.a.y - v.de.y) * p - arco * 4 * p * (1 - p) - v.s0 / 2 },
        { scale: (v.s0 + (v.s1 - v.s0) * p) / v.s0 },
        { rotate: `${Math.sin(p * Math.PI) * 16}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[styles.vuelo, { width: v.s0, height: v.s0 }, style]}>
      <FoodIcon id={v.id} size={v.s0} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // La mesa: un mantel verde claro con su borde, plano (sin sombra dentro de la tarjeta blanca).
  mesaCard: { padding: 8, backgroundColor: VIDA.suave, borderBottomWidth: 6, borderBottomColor: VIDA.borde, elevation: 0, shadowOpacity: 0 },
  lista: { position: 'absolute', top: 0, right: 0 },
  grupo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  marca: { borderRadius: 999, borderWidth: 2.5, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  marcaLista: { backgroundColor: VIDA.color, borderColor: VIDA.color },
  grupoTexto: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink },
  grupoListo: { color: VIDA.hondo },
  bandejaVista: { flex: 1, marginTop: 8 },
  scroll: { paddingBottom: PIE },
  // De dónde salen las metas del plato: una línea chica al pie.
  fuente: { marginTop: 4, fontFamily: fonts.body, fontSize: 13, color: colors.ink2, textAlign: 'center' },
  // La última fila, si queda corta, va centrada.
  bandeja: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: HUECO },
  ficha: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    paddingHorizontal: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.paper,
    borderWidth: 2,
    borderColor: colors.line,
    // ADN: ficha tipo tecla, con su borde de abajo más grueso.
    borderBottomWidth: 4,
  },
  fichaServida: { borderColor: VIDA.color, backgroundColor: VIDA.suave, borderBottomColor: VIDA.hondo },
  fichaText: { alignSelf: 'stretch', textAlign: 'center', fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: colors.ink },
  fichaCheck: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: VIDA.color,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vuelo: { position: 'absolute', left: 0, top: 0 },
});
