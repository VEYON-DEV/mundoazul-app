import { AVATAR_RENDERER_VERSION, type AvatarConfig, COLOR_FIELDS, DEFAULT_AVATAR, LEVEL_FIELDS, SHAPE_FIELDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  garmentCamera,
  garmentKey,
  garmentPreview,
  garmentRig,
  hiddenParts,
  PICTURED,
  type PicturedKey,
  partsOf,
  VIEW_FIELDS,
  VIEW_OF,
  visibleBox,
  wearing,
} from '../src/features/avatar/garment-preview';
import { BLOCK_MATERIAL } from '../src/world/blocks';

// Un personaje que pasa por las ramas raras: mandil (cuelga de la cadera), pollera, cuerpo ancho y cosas en la mano.
const VARIED: AvatarConfig = { ...DEFAULT_AVATAR, top: 'mandil', bottom: 'pollera', build: 2, belly: 2, neck: 'chal', wrist: 'ambos', hand: 'baston', height: 2 };
const BASES = [DEFAULT_AVATAR, VARIED];
const ids = (field: PicturedKey) => Object.keys(SHAPE_FIELDS[field]);
const FIELDS = (Object.keys(DEFAULT_AVATAR) as (keyof AvatarConfig)[]).filter((f) => f !== 'v');

/** Otro valor válido del campo (forma, nivel o color). */
function other(c: AvatarConfig, field: keyof AvatarConfig): string | number {
  if (field in SHAPE_FIELDS) return Object.keys(SHAPE_FIELDS[field as keyof typeof SHAPE_FIELDS]).find((id) => id !== c[field])!;
  if (field in LEVEL_FIELDS) {
    const { min, max } = LEVEL_FIELDS[field as keyof typeof LEVEL_FIELDS];
    return c[field] === max ? min : max;
  }
  const presets = Object.values(COLOR_FIELDS[field as keyof typeof COLOR_FIELDS].presets) as { hex: string }[];
  return presets.find((p) => p.hex !== c[field])!.hex;
}

/** Huella de todo lo que se ve: posiciones, colores y ubicación de cada malla visible propia. */
function visible(root: THREE.Object3D): string {
  root.updateMatrixWorld(true);
  const out: number[] = [];
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.shared) return;
    let h = 2166136261;
    const mix = (values: ArrayLike<number>) => {
      for (let i = 0; i < values.length; i++) h = Math.imul(h ^ Math.round(values[i]! * 1e5), 16777619);
    };
    mix(mesh.matrixWorld.elements);
    for (const attr of Object.values(mesh.geometry.attributes)) mix(attr.array as ArrayLike<number>);
    out.push(h >>> 0);
  });
  return out.join(',');
}

const shown = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

describe('miniaturas de ropa en 3D', () => {
  it('la clave lleva todo lo que cambia la parte visible, y nada más cambia lo que se ve', () => {
    for (const base of BASES) {
      for (const field of PICTURED) {
        const view = VIEW_OF[field];
        for (const id of ids(field)) {
          const look = wearing(base, field, id);
          if (look.pattern === 'flores') continue; // con flores la clave es el personaje entero (abajo)
          const before = visible(garmentRig(look, view).root);
          for (const f of FIELDS.filter((k) => !VIEW_FIELDS[view].includes(k))) {
            const changed = wearing({ ...base, [f]: other(base, f) } as AvatarConfig, field, id);
            if (changed.pattern === 'flores' || changed[field] !== id) continue;
            expect(garmentKey(changed, field), `${field}=${id} con ${f}`).toBe(garmentKey(look, field));
            expect(visible(garmentRig(changed, view).root), `${field}=${id} con ${f}`).toBe(before);
          }
        }
      }
    }
  });

  it('con flores la clave es el personaje entero (las flores se reparten con todo como semilla)', () => {
    const look = wearing({ ...DEFAULT_AVATAR, pattern: 'flores' }, 'top', 'polo');
    expect(garmentKey({ ...look, hairColor: '#000000' }, 'top')).not.toBe(garmentKey(look, 'top'));
    // Los pies no muestran el estampado: ahí las flores no cuentan.
    const feet = wearing({ ...DEFAULT_AVATAR, pattern: 'flores' }, 'shoes', 'botas');
    expect(garmentKey({ ...feet, hairColor: '#000000' }, 'shoes')).toBe(garmentKey(feet, 'shoes'));
  });

  it('cada opción de un campo tiene su propia clave, y un color distinto da otra clave', () => {
    for (const field of PICTURED) {
      const keys = ids(field).map((id) => garmentKey(wearing(DEFAULT_AVATAR, field, id), field));
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) expect(key.startsWith(`ropa:${AVATAR_RENDERER_VERSION}:`)).toBe(true);
    }
    const blue = wearing(DEFAULT_AVATAR, 'top', 'polo');
    expect(garmentKey({ ...blue, topColor: '#000000' }, 'top')).not.toBe(garmentKey(blue, 'top'));
    expect(garmentKey({ ...blue, shoesColor: '#000000' }, 'top')).toBe(garmentKey(blue, 'top'));
  });

  it('lo que lleva en la mano no es ropa: no entra en la miniatura', () => {
    const plain = wearing({ ...DEFAULT_AVATAR, hand: 'ninguno' }, 'top', 'casaca');
    const cane = wearing({ ...DEFAULT_AVATAR, hand: 'baston' }, 'top', 'casaca');
    expect(garmentKey(cane, 'top')).toBe(garmentKey(plain, 'top'));
    expect(visible(garmentRig(cane, 'upper').root)).toBe(visible(garmentRig(plain, 'upper').root));
  });

  it('cada vista muestra solo su parte del cuerpo', () => {
    const upper = garmentRig(wearing(DEFAULT_AVATAR, 'top', 'polo'), 'upper');
    expect(shown(upper.torso) && shown(upper.armL) && shown(upper.elbowR)).toBe(true);
    expect([upper.head, upper.legL, upper.kneeR, ...partsOf(upper, 'pelvis'), ...partsOf(upper, 'shadow')].some(shown)).toBe(false);
    // El vestido y el mandil cuelgan de la cadera: ahí la cadera sí se ve.
    for (const top of ['vestido', 'mandil']) {
      const rig = garmentRig(wearing(DEFAULT_AVATAR, 'top', top), 'upper');
      expect(partsOf(rig, 'pelvis').every(shown), top).toBe(true);
      expect(hiddenParts(wearing(DEFAULT_AVATAR, 'top', top), 'upper')).not.toContain('pelvis');
    }
    const lower = garmentRig(wearing(DEFAULT_AVATAR, 'bottom', 'falda'), 'lower');
    expect(shown(lower.torso) || shown(lower.head) || shown(lower.armL)).toBe(false);
    expect(partsOf(lower, 'pelvis').every(shown) && shown(lower.legL) && shown(lower.kneeR)).toBe(true);
    const feet = garmentRig(wearing(DEFAULT_AVATAR, 'shoes', 'botas'), 'feet');
    expect(shown(feet.torso) || partsOf(feet, 'pelvis').some(shown)).toBe(false);
    expect(shown(feet.kneeL) && shown(feet.kneeR)).toBe(true);
  });

  it('la cámara encuadra la prenda entera, con margen y sin quedar chica', () => {
    for (const base of BASES) {
      for (const field of PICTURED) {
        const view = VIEW_OF[field];
        for (const id of ids(field)) {
          const rig = garmentRig(wearing(base, field, id), view);
          const box = visibleBox(rig.root, view);
          expect(box.isEmpty(), `${field}=${id}`).toBe(false);
          const camera = garmentCamera(box, view);
          let reach = 0;
          for (const x of [box.min.x, box.max.x])
            for (const y of [box.min.y, box.max.y])
              for (const z of [box.min.z, box.max.z]) {
                const p = new THREE.Vector3(x, y, z).project(camera);
                reach = Math.max(reach, Math.abs(p.x), Math.abs(p.y));
              }
          expect(reach, `${field}=${id}`).toBeLessThanOrEqual(0.951);
          expect(reach, `${field}=${id}`).toBeGreaterThan(0.9);
        }
      }
    }
  });

  it('al terminar libera sus geometrías, pero no el material ni la sombra compartidos', () => {
    let materialFreed = false;
    const onMaterial = () => {
      materialFreed = true;
    };
    BLOCK_MATERIAL.addEventListener('dispose', onMaterial);
    const frame = garmentPreview(VARIED, 'shoes', 'zapatillas').create();
    const own: THREE.BufferGeometry[] = [];
    const shared: THREE.BufferGeometry[] = [];
    frame.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) (mesh.userData.shared ? shared : own).push(mesh.geometry);
    });
    const freed = new Set<THREE.BufferGeometry>();
    for (const g of [...own, ...shared]) g.addEventListener('dispose', () => freed.add(g));
    frame.dispose();
    BLOCK_MATERIAL.removeEventListener('dispose', onMaterial);
    expect(own.length).toBeGreaterThan(5);
    expect(own.every((g) => freed.has(g))).toBe(true);
    expect(shared.some((g) => freed.has(g))).toBe(false);
    expect(materialFreed).toBe(false);
  });
});
