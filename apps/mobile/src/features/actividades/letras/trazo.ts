import type { Glifo, Segmento } from './glifos';

export interface Punto { x: number; y: number }
export type Tinta = readonly (readonly Punto[])[];
export type EvaluacionTrazo = 'bien' | 'falta' | 'lejos';

const PASO = 0.05;
const COBERTURA_MINIMA = 0.7;
const TOLERANCIA_COBERTURA = 0.2;
// El porcentaje por sí solo deja pasar huecos largos, como la abertura de una C al pedir O.
const HUECO_MAXIMO = 0.5;
const TINTA_CERCA_MINIMA = 0.85;
const TRAZO_CORTO = 0.16;
export const TOLERANCIA_TRAZO = 0.24;

const distancia = (a: Punto, b: Punto): number => Math.hypot(a.x - b.x, a.y - b.y);
const distanciaCuadrada = (a: Punto, b: Punto): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

function muestrear(longitud: number, punto: (t: number) => Punto): Punto[] {
  const count = Math.max(1, Math.ceil(longitud / PASO));
  return Array.from({ length: count + 1 }, (_, index) => punto(index / count));
}

function recta(a: Punto, b: Punto): Punto[] {
  return muestrear(distancia(a, b), (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
}

function unir(segmentos: readonly Punto[][]): Punto[] {
  const puntos: Punto[] = [];
  for (const segmento of segmentos) {
    for (const punto of segmento) {
      const ultimo = puntos.at(-1);
      if (!ultimo || distancia(ultimo, punto) > 1e-9) puntos.push(punto);
    }
  }
  return puntos;
}

function muestrearLinea(puntos: readonly Punto[]): Punto[] {
  if (puntos.length <= 1) return [...puntos];
  return unir(puntos.slice(1).map((punto, index) => recta(puntos[index]!, punto)));
}

function muestrearSegmento(segmento: Segmento): Punto[] {
  switch (segmento.t) {
    case 'l': return recta({ x: segmento.x1, y: segmento.y1 }, { x: segmento.x2, y: segmento.y2 });
    case 'p': return muestrearLinea(segmento.puntos.map(([x, y]) => ({ x, y })));
    case 'a': {
      const inicio = segmento.desde * Math.PI / 180;
      const barrido = (segmento.hasta - segmento.desde) * Math.PI / 180;
      return muestrear(Math.abs(barrido) * Math.max(segmento.rx, segmento.ry), (t) => ({
        x: segmento.cx + segmento.rx * Math.cos(inicio + barrido * t),
        y: segmento.cy + segmento.ry * Math.sin(inicio + barrido * t),
      }));
    }
  }
}

export interface GuiaTrazo {
  puntos: readonly Punto[];
  inicio: Punto;
  direccion: Punto;
  corto: boolean;
}

export function muestrearGlifo(glifo: Glifo): GuiaTrazo[] {
  return glifo.trazos.flatMap((trazo) => {
    const puntos = unir(trazo.map(muestrearSegmento));
    const inicio = puntos[0];
    if (!inicio) return [];
    const direccion = puntos.find((punto) => distancia(inicio, punto) >= 0.15) ?? puntos.at(-1)!;
    const longitud = puntos.reduce((suma, punto, i) => suma + (i ? distancia(puntos[i - 1]!, punto) : 0), 0);
    return [{ puntos, inicio, direccion, corto: longitud <= TRAZO_CORTO }];
  });
}

function cubierto(trazo: GuiaTrazo, tinta: readonly Punto[]): boolean {
  if (trazo.corto) return tinta.some((punto) => distanciaCuadrada(punto, trazo.inicio) <= TOLERANCIA_TRAZO ** 2);
  let cubiertos = 0;
  let hueco = 0;
  let huecoInicial = 0;
  let anterior: Punto | undefined;
  for (const punto of trazo.puntos) {
    if (tinta.some((muestra) => distanciaCuadrada(muestra, punto) <= TOLERANCIA_COBERTURA ** 2)) {
      cubiertos += 1;
      hueco = 0;
      anterior = undefined;
      continue;
    }
    if (anterior) hueco += distancia(anterior, punto);
    if (hueco > HUECO_MAXIMO) return false;
    if (!cubiertos) huecoInicial = hueco;
    anterior = punto;
  }
  const cerrado = distancia(trazo.inicio, trazo.puntos.at(-1)!) < PASO;
  return cubiertos / trazo.puntos.length >= COBERTURA_MINIMA && (!cerrado || huecoInicial + hueco <= HUECO_MAXIMO);
}

export function evaluarTrazo(guia: readonly GuiaTrazo[], tinta: Tinta): EvaluacionTrazo {
  return revisarTrazo(guia, tinta).resultado;
}

/** El faltante usa la numeración de la guía, que empieza en 1. */
export function revisarTrazo(guia: readonly GuiaTrazo[], tinta: Tinta): { resultado: EvaluacionTrazo; faltante: number | null } {
  const puntos = tinta.flatMap(muestrearLinea);
  if (!puntos.length || !guia.length) return { resultado: 'falta', faltante: guia.length ? 1 : null };
  const asignadas = guia.map((): Punto[] => []);
  let cerca = 0;
  for (const punto of puntos) {
    let indice = -1;
    let minima = Infinity;
    for (const [i, trazo] of guia.entries()) {
      for (const muestra of trazo.puntos) {
        const separacion = distanciaCuadrada(punto, muestra);
        if (separacion < minima) {
          minima = separacion;
          indice = i;
        }
      }
    }
    if (minima <= TOLERANCIA_TRAZO ** 2) {
      asignadas[indice]!.push(punto);
      cerca += 1;
    }
  }
  if (cerca / puntos.length < TINTA_CERCA_MINIMA) return { resultado: 'lejos', faltante: null };
  const indice = guia.findIndex((trazo, i) => !cubierto(trazo, asignadas[i]!));
  return indice === -1 ? { resultado: 'bien', faltante: null } : { resultado: 'falta', faltante: indice + 1 };
}
