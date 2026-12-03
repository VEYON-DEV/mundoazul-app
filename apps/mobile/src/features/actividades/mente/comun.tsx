import { type ReactNode, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { FOOD_NAME, type FoodId } from '../../../ui/illustrations/food';

/*
 * Piezas comunes de los juegos del Bosque de la Mente (Lista del mercado y
 * Encuentra las parejas): productos, nivel adaptable, azar y la rejilla que cabe a la vista.
 */

/** Color de la isla (islands.ts) y tonos para texto y fondos con buen contraste. */
export const MENTE = { color: '#8C6CF0', hondo: '#4C2FB0', suave: '#F2EDFF', borde: '#D8CCFB' } as const;

/**
 * Productos del mercado que se distinguen bien a simple vista. Sin menestras
 * ni quinua: su dibujo es un tazón, igual que el arroz.
 */
export const MERCADO: readonly FoodId[] = [
  'papa',
  'choclo',
  'palta',
  'limon',
  'arroz',
  'pan',
  'leche',
  'huevos',
  'cebolla',
  'tomate',
  'platano',
  'queso-fresco',
  'aji-amarillo',
  'zanahoria',
  'manzana',
  'pollo',
  'pescado',
  'lechuga',
  'brocoli',
  'camote',
];

/** Nombre para leer en voz alta: "ají amarillo". */
export const nombreDicho = (id: FoodId) => FOOD_NAME[id].toLowerCase();

export { enumerar } from '../../../lib/texto';

/* ---------- Azar (compartido en src/lib/azar.ts) ---------- */

export { barajar, elegir } from '../../../lib/azar';

/* ---------- Nivel adaptable ---------- */

/*
 * La dificultad sigue al último resultado (entrenamiento adaptativo, Lampit et
 * al. 2014). Vive en memoria mientras la app está abierta: al volver a abrirla
 * se empieza otra vez por el nivel cómodo.
 */
const niveles = new Map<string, number>();

/** Niveles posibles de menor a mayor; sube con `sube` o más y baja con menos de `baja`. */
export interface Escala {
  pasos: readonly number[];
  inicial: number;
  sube: number;
  baja: number;
}

export const nivelActual = (id: string, e: Escala) => niveles.get(id) ?? e.inicial;

/** Siguiente nivel según el puntaje (sin guardarlo). */
export function siguienteNivel(actual: number, score: number, e: Escala): number {
  const i = Math.max(0, e.pasos.indexOf(actual));
  const j = score >= e.sube ? i + 1 : score < e.baja ? i - 1 : i;
  return e.pasos[Math.min(e.pasos.length - 1, Math.max(0, j))]!;
}

export const guardarNivel = (id: string, nivel: number) => void niveles.set(id, nivel);

/* ---------- Ganchos ---------- */

/** Siempre la última versión de un valor (para callbacks estables). */
export function useUltimo<T>(valor: T) {
  const ref = useRef(valor);
  ref.current = valor;
  return ref;
}

/* ---------- Rejilla que cabe a la vista ---------- */

/** Medida de cada casilla; `fila` es el ancho de una fila entera. */
export interface Casilla {
  ancho: number;
  alto: number;
  fila: number;
}

/** Margen para que el foco y las sombras de las casillas no se corten en los bordes. */
const MARGEN = 6;

/**
 * Columnas iguales que llenan el ancho y casillas que se estiran o se achican (entre `altoMin` y
 * `altoMax`) para que todas se vean sin bajar. Si ni con la menor caben (letra grande), se puede
 * bajar. La última fila queda a la izquierda.
 */
export function Rejilla<T>({
  items,
  columnas,
  gap = 10,
  altoMin,
  altoMax,
  render,
}: {
  items: readonly T[];
  columnas: number;
  gap?: number;
  altoMin: number;
  altoMax: number;
  render: (item: T, casilla: Casilla, i: number) => ReactNode;
}) {
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const filas = Math.ceil(items.length / columnas);
  // Alto que le tocaría a cada fila para llenar el espacio sin bajar.
  const libre = area ? Math.floor((area.h - MARGEN * 2 - gap * (filas - 1)) / filas) : 0;
  const ancho = area ? Math.floor((area.w - MARGEN * 2 - gap * (columnas - 1)) / columnas) : 0;
  const casilla: Casilla | null =
    ancho > 0 ? { ancho, alto: Math.max(altoMin, Math.min(altoMax, libre)), fila: ancho * columnas + gap * (columnas - 1) } : null;
  const desborda = libre < altoMin;
  return (
    <View
      style={styles.area}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setArea((a) => (a && a.w === width && a.h === height ? a : { w: width, h: height }));
      }}
    >
      {casilla ? (
        <ScrollView scrollEnabled={desborda} showsVerticalScrollIndicator={desborda} contentContainerStyle={[styles.rejilla, { gap }]}>
          {items.map((it, i) => render(it, casilla, i))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', padding: MARGEN },
});
