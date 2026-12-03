import type { ReactNode } from 'react';
import { Circle, G, Path, Rect } from 'react-native-svg';
import { deepen, lighten } from './tint';

/*
 * Cómo se describe el planeta de una isla (cuadro de 100 × 100): su tierra,
 * lo que hay sobre ella, los monumentos que sobresalen del horizonte (la
 * silueta propia de cada isla) y lo que gira a su alrededor.
 */

/** Centro y radio del planeta; arriba queda aire para sus monumentos. */
export const CX = 50;
export const CY = 57;
export const R = 33;
/** Anillo: semiejes e inclinación. */
export const ORBIT_RX = 47;
export const ORBIT_RY = 10;
export const ORBIT = `rotate(-14 ${CX} ${CY})`;

/** Colores con que se pinta: despierto (los de su isla) o dormido (grises). */
export interface Palette {
  sea: string;
  grass: string;
  grassDark: string;
  sand: string;
  soil: string;
  rock: string;
  trunk: string;
  leaf: string;
  leafDark: string;
  wall: string;
  roof: string;
  glass: string;
  accent: string;
  accentDark: string;
  accentLight: string;
  gold: string;
  glow: string;
  line: string;
  /** Cinco colores de fiesta (banderines, libros, flores). */
  flags: readonly [string, string, string, string, string];
}

const ASLEEP: Palette = {
  sea: '#B8C1CF',
  grass: '#DCE2EB',
  grassDark: '#C9D1DD',
  sand: '#E4E8EF',
  soil: '#BCC4D1',
  rock: '#C2CAD6',
  trunk: '#AEB7C6',
  leaf: '#CDD4DF',
  leafDark: '#B9C2D0',
  wall: '#EEF1F6',
  roof: '#B3BCCA',
  glass: '#DDE3EC',
  accent: '#B8C1CF',
  accentDark: '#9AA5B6',
  accentLight: '#DCE2EB',
  gold: '#C9D1DD',
  glow: '#EEF1F6',
  line: '#8E99AB',
  flags: ['#C9D1DD', '#DCE2EB', '#BCC4D1', '#D3DAE4', '#C2CAD6'],
};

export function palette(color: string, grass: string, locked: boolean): Palette {
  if (locked) return ASLEEP;
  return {
    sea: color,
    grass,
    grassDark: deepen(grass, 0.28),
    sand: '#F6E2A6',
    soil: '#8B5A3C',
    rock: '#C9D3E3',
    trunk: '#7A4E2D',
    leaf: '#4CBF6A',
    leafDark: '#2F8A3E',
    wall: '#FFF4E0',
    roof: deepen(color, 0.12),
    glass: '#BFE6F5',
    accent: color,
    accentDark: deepen(color, 0.35),
    accentLight: lighten(color, 0.5),
    gold: '#F2B233',
    glow: '#FFF1B8',
    line: '#0E2A5C',
    flags: ['#E5484D', '#FCD34D', '#2E9E5B', '#3B6FD8', '#F28AB0'],
  };
}

type Draw = (p: Palette) => ReactNode;

/**
 * Algo que sobresale del horizonte, dibujado de pie sobre (0, 0) con el arriba
 * hacia -y (la base baja hasta y = 2 para asentarse en la curva).
 */
export interface Landmark {
  /** Dónde se para: grados desde la cima del planeta (negativo, a la izquierda). */
  at: number;
  /** Cuánto se alza sobre la superficie. */
  height: number;
  /** Su silueta completa: la neblina dormida también la cubre. */
  outline: string;
  draw: Draw;
}

export interface PlanetDesign {
  /** Pasto propio (el de la base de la isla en 3D). */
  grass: string;
  /** Continentes, dentro del disco. */
  land: readonly string[];
  /** Lo que se ve sobre la tierra, dentro del disco. */
  surface: Draw;
  landmarks: readonly Landmark[];
  /** Lo que gira alrededor: detrás del planeta y delante. */
  orbit?: { back?: Draw; front: Draw };
}

const RAD = Math.PI / 180;

/** Para un monumento sobre la superficie, a `at` grados de la cima. */
export function stand(at: number): string {
  const r = R - 1.5;
  return `translate(${(CX + r * Math.sin(at * RAD)).toFixed(2)} ${(CY - r * Math.cos(at * RAD)).toFixed(2)}) rotate(${at})`;
}

/** Altura (y) de lo más alto del planeta con sus monumentos: ahí termina de despertar. */
export function summit(d: PlanetDesign): number {
  return Math.min(CY - R, ...d.landmarks.map((l) => CY - (R - 1.5 + l.height) * Math.cos(l.at * RAD)));
}

const f = (n: number) => n.toFixed(1);

/** Contorno orgánico alrededor de (x, y); cada valor de `k` estira o encoge un tramo. */
export function blob(x: number, y: number, rx: number, ry: number, k: readonly number[]): string {
  const n = k.length;
  const pts = k.map((s, i) => [x + Math.cos((i / n) * Math.PI * 2) * rx * s, y + Math.sin((i / n) * Math.PI * 2) * ry * s] as const);
  const mid = (i: number) => {
    const a = pts[i % n]!;
    const b = pts[(i + 1) % n]!;
    return `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  };
  let d = `M${mid(n - 1)}`;
  for (let i = 0; i < n; i++) d += `Q${f(pts[i]![0])} ${f(pts[i]![1])} ${mid(i)}`;
  return `${d}Z`;
}

const CROWN = [1, 1.1, 0.92, 1, 1.15, 0.95, 1, 1.05] as const;

/** Tierra en la cima del planeta, para que sus monumentos no queden sobre el mar. */
export function crown(grassy = 0): string {
  return blob(50, 33, 28, 11 + grassy, CROWN);
}

/** Punto del anillo a `t` vueltas (0…1); delante del planeta cuando 0 < t < 0.5. */
export function onOrbit(t: number, rx = ORBIT_RX, ry = ORBIT_RY): readonly [number, number] {
  return [CX + Math.cos(t * Math.PI * 2) * rx, CY + Math.sin(t * Math.PI * 2) * ry];
}

/** Mitad de atrás (arriba) o de adelante (abajo) del anillo. */
export function orbitArc(half: 'back' | 'front', rx = ORBIT_RX, ry = ORBIT_RY): string {
  return half === 'back' ? `M${CX - rx} ${CY}A${rx} ${ry} 0 0 1 ${CX + rx} ${CY}` : `M${CX + rx} ${CY}A${rx} ${ry} 0 0 1 ${CX - rx} ${CY}`;
}

const FRUIT = [
  [-0.45, 0.2],
  [0.4, -0.3],
  [0.1, 0.5],
] as const;

/** Árbol que sobresale del horizonte: tronco y copa redonda (con fruta si se pide). */
export function treeMark(at: number, height: number, r: number, crown: (p: Palette) => string, fruit?: (p: Palette) => string): Landmark {
  const cy = -(height - r);
  const neck = cy + Math.sqrt(r * r - 0.64);
  return {
    at,
    height,
    outline: `M-0.8 2V${f(neck)}A${r} ${r} 0 1 1 0.8 ${f(neck)}V2Z`,
    draw: (p) => (
      <>
        <Rect x={-0.8} y={cy} width={1.6} height={2 - cy} fill={p.trunk} />
        <Circle cx={0} cy={cy} r={r} fill={crown(p)} />
        <Circle cx={-r * 0.32} cy={cy - r * 0.32} r={r * 0.42} fill="#FFFFFF" opacity={0.22} />
        {fruit ? FRUIT.map(([dx, dy]) => <Circle key={dx} cx={dx * r} cy={cy + dy * r} r={r * 0.17} fill={fruit(p)} />) : null}
      </>
    ),
  };
}

/** Arbolitos vistos desde arriba sobre la tierra: [x, y, radio]. */
export function grove(trees: readonly (readonly [number, number, number])[], crown: string, shine: string): ReactNode {
  return trees.map(([x, y, r]) => (
    <G key={`${x}-${y}`}>
      <Circle cx={x + r * 0.25} cy={y + r * 0.35} r={r} fill="#0E2A5C" opacity={0.14} />
      <Circle cx={x} cy={y} r={r} fill={crown} />
      <Circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.45} fill={shine} />
    </G>
  ));
}

/** Ángulo (grados) del anillo en `t`, para girar lo que va colgado de él. */
export function orbitAngle(t: number, rx = ORBIT_RX, ry = ORBIT_RY): number {
  const a = t * Math.PI * 2;
  return (Math.atan2(ry * Math.cos(a), -rx * Math.sin(a)) * 180) / Math.PI;
}

/** Casita con techo de dos aguas, chimenea, puerta y ventana. */
export function houseMark(at: number): Landmark {
  return {
    at,
    height: 12.6,
    outline: 'M-5.5 2V-5.6H-7L0-12L3-9.3V-12.6H4.8V-7.7L7-5.6H5.5V2Z',
    draw: (p) => (
      <>
        <Rect x={3} y={-12.6} width={1.8} height={5} fill={p.trunk} />
        <Rect x={-5.5} y={-6} width={11} height={8} fill={p.wall} />
        <Path d="M-7-5.6L0-12L7-5.6Z" fill={p.roof} />
        <Rect x={-1.2} y={-3.6} width={2.4} height={5.6} rx={0.6} fill={p.trunk} />
        <Rect x={2} y={-4} width={2.4} height={2.4} rx={0.4} fill={p.glass} />
        <Rect x={-4.4} y={-4} width={2.4} height={2.4} rx={0.4} fill={p.glass} />
      </>
    ),
  };
}
