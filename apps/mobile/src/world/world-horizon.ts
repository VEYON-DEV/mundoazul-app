import * as THREE from 'three';
import { seeded } from './blocks';
import { type Field, HorizonMesh } from './world-horizon-mesh';
import { fbm, lookup, noise, smooth } from './world-horizon-noise';
import { groves, shoreField } from './world-horizon-shore';

/*
 * El horizonte que comparten todas las islas, en tres distancias que la bruma
 * aclara de a poco (más lejos, menos contraste):
 *  - la otra orilla: playas, promontorios de roca, desembocaduras y arboledas;
 *  - las estribaciones: lomas redondas con bosques, prados y andenes;
 *  - la cordillera: cumbres asimétricas de roca en estratos, crestas quebradas,
 *    desfiladeros y nieve en lo alto.
 * El sol de costado ilumina las caras +x y deja en sombra fría las +z: cada
 * cumbre se lee con su lado claro y su lado oscuro. Las alturas están medidas
 * para la cámara cercana: las cumbres caben bajo el borde de arriba de la
 * pantalla vertical, y la cordillera asoma por los valles de las estribaciones.
 */

/** Franjas hacia atrás de la fila de islas (se solapan apenas: sin rendijas entre capas). */
const SHORE: readonly [number, number] = [92, 129.5];
const HILLS: readonly [number, number] = [127, 181];
const RANGE: readonly [number, number] = [178, 256];

const C = (hex: string) => new THREE.Color(hex);

/* ---------- Cordillera ---------- */

const SNOW = C('#F4F7FF');
/** Roca en estratos que se alternan, y su tono tibio. */
const ROCK = [C('#4E5A88'), C('#5D6393')] as const;
const ROCK_WARM = C('#76678A');
/** Faldas con monte, azuladas por la distancia. */
const SKIRT = C('#476E7A');
const CRAG = C('#454E76');

interface Peak {
  u: number;
  v: number;
  h: number;
  /** Ancho de la falda izquierda y derecha (cumbres asimétricas) y hacia atrás. */
  wl: number;
  wr: number;
  wv: number;
  /** Más de 1: laderas cóncavas y cumbre aguda. */
  k: number;
}

function rangeField(u0: number, u1: number, gorges: readonly number[], rand: () => number): Field {
  const peaks: Peak[] = [];
  for (let u = u0 - 20; u < u1 + 20; ) {
    const major = rand() < 0.3;
    const h = major ? 23 + rand() * 6 : 11 + rand() * 10;
    peaks.push({ u, v: RANGE[0] + 18 + rand() * 30, h, wl: h * (0.9 + rand() * 1.1), wr: h * (0.9 + rand() * 1.1), wv: h * (0.8 + rand() * 0.5), k: 1.1 + rand() * 0.6 });
    u += major ? 18 + rand() * 14 : 10 + rand() * 12;
  }
  /** Línea de nieve: baja y sube a lo largo de la cordillera. */
  const snowline = lookup(u0, u1, (u) => 15 + 5 * noise(u * 0.035, 1.5, 83));
  /** El lomo que une las cumbres: dónde va y cuán alto. */
  const spineAt = lookup(u0, u1, (u) => RANGE[0] + 34 + 16 * (noise(u * 0.02, 3, 71) - 0.5));
  const spineH = lookup(u0, u1, (u) => 5 + 9 * fbm(u * 0.03, 0.5, 73));
  const widest = Math.max(...peaks.map((p) => Math.max(p.wl, p.wr)));
  return {
    cell: 3.6,
    step: 1.8,
    u0,
    u1,
    v0: RANGE[0],
    v1: RANGE[1],
    height(u, v) {
      let h = 0;
      // Las cumbres van ordenadas a lo largo: solo se miran las que alcanzan hasta aquí.
      let first = 0;
      while (first < peaks.length && peaks[first]!.u < u - widest) first++;
      for (let n = first; n < peaks.length && peaks[n]!.u <= u + widest; n++) {
        const p = peaks[n]!;
        const du = u - p.u;
        const w = du < 0 ? p.wl : p.wr;
        if (du * du > w * w) continue;
        const d = Math.hypot(du / w, (v - p.v) / p.wv);
        if (d < 1) h = Math.max(h, p.h * Math.pow(1 - d, p.k));
      }
      // Un lomo une las cumbres: es una cordillera, no conos sueltos.
      h = Math.max(h, spineH(u) * Math.max(0, 1 - Math.abs(v - spineAt(u)) / 24));
      // Crestas quebradas: muescas y agujas de pocas columnas.
      h *= 0.6 + 0.8 * fbm(u * 0.11, v * 0.11, 79);
      for (const g of gorges) {
        const a = Math.abs(u - g) / 10;
        if (a < 1) h *= 0.15 + 0.85 * a * a;
      }
      // Las más altas se achatan un poco: caben bajo el borde de la pantalla.
      if (h > 26) h = 26 + (h - 26) * 0.4;
      return h * smooth(RANGE[0], RANGE[0] + 16, v);
    },
    paint(u, v, h, out) {
      const line = snowline(u);
      if (h > line + 2.5 || (h > line - 2.5 && fbm(u * 0.3, v * 0.3, 89) > 0.3 + (line + 2.5 - h) / 10)) {
        out.copy(SNOW);
        return;
      }
      out.copy(ROCK[Math.floor(h / 3.2) % 2]!).lerp(ROCK_WARM, noise(u * 0.06, v * 0.06, 97) * 0.6);
      if (h < 9) out.lerp(SKIRT, smooth(9, 3, h));
    },
    cliff(u, v, h, out) {
      out.copy(CRAG).lerp(ROCK_WARM, noise(u * 0.08, v * 0.08, 101) * 0.4);
      if (h > snowline(u) + 5) out.lerp(SNOW, 0.25);
    },
  };
}

/* ---------- Estribaciones ---------- */

const MEADOW = [C('#7FAA58'), C('#9DB665')] as const;
const FOREST = [C('#3B7150'), C('#2F6047')] as const;
/** Andenes: franjas de cultivo que cambian de color en cada escalón. */
const TERRACE = [C('#C2AE60'), C('#86B657'), C('#AE8B52')] as const;
const OUTCROP = C('#998E78');
const EARTH = C('#86765E');

interface Knoll {
  u: number;
  v: number;
  r: number;
  h: number;
}

type HillsField = Field & { wooded(u: number, v: number): boolean };

function hillsField(u0: number, u1: number, gorges: readonly number[], rand: () => number): HillsField {
  const knolls: Knoll[] = [];
  for (let u = u0; u < u1; u += 9 + rand() * 14) knolls.push({ u, v: HILLS[0] + 12 + rand() * 32, r: 8 + rand() * 9, h: 5 + rand() * 7 });
  const wooded = (u: number, v: number) => fbm(u * 0.045, v * 0.06, 107) > 0.5;
  const terraced = (u: number, v: number) => noise(u * 0.028, v * 0.05, 109) > 0.68;
  return {
    cell: 3,
    step: 1,
    u0,
    u1,
    v0: HILLS[0],
    v1: HILLS[1],
    wooded,
    height(u, v) {
      const t = (v - HILLS[0]) / (HILLS[1] - HILLS[0]);
      let h = 2.4 + 5 * t + 7 * (fbm(u * 0.03, v * 0.045, 103) - 0.35);
      // Lomas redondas, a diferencia de las cumbres agudas de atrás (van ordenadas a lo largo).
      for (const k of knolls) {
        if (k.u < u - 17) continue;
        if (k.u > u + 17) break;
        const d2 = ((u - k.u) ** 2 + ((v - k.v) / 0.8) ** 2) / (k.r * k.r);
        if (d2 < 1) h = Math.max(h, 1.5 + k.h * Math.sqrt(1 - d2));
      }
      // Valles de los ríos que bajan de los desfiladeros.
      for (const g of gorges) {
        const a = Math.abs(u - g) / 8;
        if (a < 1) h *= a;
      }
      // Copas del bosque: su borde de arriba se ve áspero.
      if (wooded(u, v) && noise(u * 0.6, v * 0.6, 113) > 0.5) h += 1;
      return h;
    },
    paint(u, v, h, out) {
      if (wooded(u, v)) out.copy(FOREST[0]).lerp(FOREST[1], noise(u * 0.15, v * 0.15, 115));
      else if (terraced(u, v) && h > 2 && h < 12) out.copy(TERRACE[Math.round(h) % 3]!);
      else {
        out.copy(MEADOW[0]).lerp(MEADOW[1], noise(u * 0.08, v * 0.08, 117));
        if (h > 10) out.lerp(OUTCROP, 0.6);
      }
    },
    cliff(u, v, _h, out) {
      out.copy(EARTH).lerp(OUTCROP, noise(u * 0.1, v * 0.1, 119));
    },
  };
}

/**
 * Arma el horizonte de punta a punta del archipiélago (`span` a lo largo de
 * `along`, hacia `back`). Devuelve una malla por trozo, sin sombras.
 */
export function buildHorizon(along: THREE.Vector3, back: THREE.Vector3, span: number): THREE.Mesh[] {
  const rand = seeded(2027);
  // Las islas van de 0 a span - 120; la cámara mira la cordillera a ±60 de la suya.
  const u0 = -150;
  const u1 = span + 20;
  const gorges: number[] = [];
  for (let u = u0 + 20 + rand() * 40; u < u1; u += 60 + rand() * 60) gorges.push(u);
  const mesh = new HorizonMesh(along, back, [-40, span - 80]);
  const shoreF = shoreField(u0, u1, SHORE, gorges);
  const hillsF = hillsField(u0, u1, gorges, rand);
  const shore = mesh.relief(shoreF);
  const hills = mesh.relief(hillsF);
  mesh.relief(rangeField(u0, u1, gorges, rand));
  groves(mesh, { shore, hills, coast: shoreF.coast, wooded: hillsF.wooded, shoreBack: SHORE[1], hills0: HILLS[0] }, u0, u1, seeded(2029));
  return mesh.build();
}
