import { type AvatarConfigV3, avatarConfigV3Schema, CLOTH, LEGACY_DEFAULT_AVATAR, LEVEL_FIELDS, SHAPE_FIELDS } from '@mundoazul/shared';
import type * as THREE from 'three';

/*
 * Casos de paridad del personaje: configuraciones v3 que el renderer anterior a v4
 * dibujó y cuya huella quedó en fixtures/person-legacy.json. El renderer v4 tiene
 * que dibujar exactamente lo mismo con la misma configuración migrada.
 */

type V3 = AvatarConfigV3;
const v3 = (patch: Partial<V3>): V3 => avatarConfigV3Schema.parse({ ...LEGACY_DEFAULT_AVATAR, ...patch });

/** Personaje que pasa por las ramas raras: mandil, pollera, cuerpo ancho, cosas en la mano. */
const VARIED: Partial<V3> = { top: 'mandil', bottom: 'pollera', build: 2, belly: 2, neck: 'chal', wrist: 'ambos', hand: 'bolso', height: 2, hairStyle: 'trenza' };
const ACCENTS = ['#E5484D', '#2E9E5B'] as const;
const SECOND = CLOTH.amarillo.hex;

export function legacyCases(): [string, V3][] {
  const cases: [string, V3][] = [['default', v3({})], ['varied', v3(VARIED)]];
  for (const [field, labels] of Object.entries(SHAPE_FIELDS)) {
    for (const id of Object.keys(labels)) {
      cases.push([`${field}=${id}`, v3({ [field]: id })]);
      cases.push([`varied:${field}=${id}`, v3({ ...VARIED, [field]: id })]);
    }
  }
  for (const [field, spec] of Object.entries(LEVEL_FIELDS)) {
    for (let level = spec.min; level <= spec.max; level++) cases.push([`${field}=${level}`, v3({ [field]: level })]);
  }
  // Cada pieza que antes compartía el acento o el segundo color, con dos tonos distintos.
  const accentPieces: Partial<V3>[] = [
    ...Object.keys(SHAPE_FIELDS.hat).map((hat) => ({ hat }) as Partial<V3>),
    ...Object.keys(SHAPE_FIELDS.neck).map((neck) => ({ neck }) as Partial<V3>),
    ...Object.keys(SHAPE_FIELDS.ears).map((ears) => ({ ears }) as Partial<V3>),
    ...Object.keys(SHAPE_FIELDS.wrist).map((wrist) => ({ wrist }) as Partial<V3>),
    ...Object.keys(SHAPE_FIELDS.hand).map((hand) => ({ hand }) as Partial<V3>),
    { hairStyle: 'recogido' }, { hairStyle: 'cola' }, { hairStyle: 'trenza' },
    { top: 'saco' }, { top: 'poncho' }, { top: 'poncho', pattern: 'andino' },
    { pattern: 'andino' }, { top: 'vestido', pattern: 'andino' }, { bottom: 'pollera' }, { top: 'mandil', bottom: 'pollera' },
  ];
  for (const piece of accentPieces) {
    for (const accentColor of ACCENTS) {
      const name = Object.entries(piece).map(([k, v]) => `${k}=${v}`).join(',');
      cases.push([`accent:${name}:${accentColor}`, v3({ ...piece, accentColor })]);
      cases.push([`accent2:${name}:${accentColor}`, v3({ ...piece, accentColor, topColor2: SECOND })]);
    }
  }
  // Semilla: flores y pecas se reparten con el personaje entero como semilla.
  for (const top of ['camisa', 'vestido', 'poncho'] as const) {
    for (const accentColor of ACCENTS) cases.push([`seed:${top}:${accentColor}`, v3({ top, pattern: 'flores', mark: 'pecas', accentColor })]);
  }
  return cases;
}

/** Huella de todo lo dibujado: ubicación, vértices, normales, colores e índices de cada malla. */
export function rigFingerprint(root: THREE.Object3D, attributes: readonly string[] = ['color', 'normal', 'position', 'uv']): string {
  root.updateMatrixWorld(true);
  let h = 2166136261;
  const mix = (values: ArrayLike<number>) => {
    for (let i = 0; i < values.length; i++) h = Math.imul(h ^ Math.round(values[i]! * 1e5), 16777619);
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mix(mesh.matrixWorld.elements);
    for (const name of Object.keys(mesh.geometry.attributes).sort()) {
      if (attributes.includes(name)) mix(mesh.geometry.attributes[name]!.array as ArrayLike<number>);
    }
    if (mesh.geometry.index) mix(mesh.geometry.index.array as ArrayLike<number>);
  });
  return (h >>> 0).toString(16);
}

/** Solo la forma: dónde está cada bloque, sin sus colores. */
export const rigShape = (root: THREE.Object3D) => rigFingerprint(root, ['position']);

/** Vecinos de prueba: la mitad mayores, cada uno con su propio generador repetible. */
export const NEIGHBOR_SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
export function neighborRand(seed: number): () => number {
  let s = seed * 977;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}
