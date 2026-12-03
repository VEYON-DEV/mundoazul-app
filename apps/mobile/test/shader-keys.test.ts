import { DEFAULT_AVATAR, SHOP_IDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BLOCK_MATERIAL } from '../src/world/blocks';
import { buildWorld } from '../src/world/build-world';
import { buildIslandBackdrop, buildIslandScenery } from '../src/world/island-backdrop';
import { FOLIAGE_MATERIAL, LIGHT_MATERIAL } from '../src/world/kit';
import { shopPreview } from '../src/world/shop-preview';
import { prepareWorldScene } from '../src/world/world-render';
import { keyWorldShaders } from '../src/world/world-shader-keys';

/*
 * three reutiliza un programa cuando dos materiales dan la misma clave, y la
 * clave de un material con onBeforeCompile es, por defecto, el texto de esa
 * función. En el celular (Hermes) las dos funciones se leen igual, así que las
 * copas con viento y las luces quedaban con un mismo programa: las luces se
 * mecían con el viento y cruzaban sus marcos, cristales y agujas.
 */

/** Un mismo texto para toda función, como el que da Hermes al no guardar el código fuente. */
const HERMES = 'function () { [bytecode] }';
const SHARED = [FOLIAGE_MATERIAL, LIGHT_MATERIAL] as const;

afterEach(() => vi.restoreAllMocks());

function asHermes<T>(read: () => T): T {
  vi.spyOn(Function.prototype, 'toString').mockReturnValue(HERMES);
  try {
    return read();
  } finally {
    vi.restoreAllMocks();
  }
}

/** Deja los dos materiales con la clave de three por defecto, como antes de cualquier entrada. */
function unkeyed() {
  for (const m of SHARED) Reflect.deleteProperty(m, 'customProgramCacheKey');
  expect(asHermes(() => SHARED.map((m) => m.customProgramCacheKey()))).toEqual([HERMES, HERMES]);
}

const keyed = () => asHermes(() => SHARED.every((m) => m.customProgramCacheKey() !== HERMES));

describe('clave de programa de los materiales con shader propio', () => {
  it('con Hermes, la clave por defecto junta dos shaders distintos (así se rompían las luces)', () => {
    const swaying = new THREE.MeshLambertMaterial({ vertexColors: true });
    swaying.onBeforeCompile = (shader) => void (shader.vertexShader += '\n// viento');
    const tinted = new THREE.MeshLambertMaterial({ vertexColors: true });
    tinted.onBeforeCompile = (shader) => void (shader.fragmentShader += '\n// tinte');
    expect(swaying.customProgramCacheKey()).not.toBe(tinted.customProgramCacheKey());
    expect(asHermes(() => swaying.customProgramCacheKey() === tinted.customProgramCacheKey())).toBe(true);
  });

  it('copas, luces y bloques quedan con claves propias; llamarla otra vez no rehace los programas', () => {
    unkeyed();
    keyWorldShaders();
    const keys = asHermes(() => [...SHARED, BLOCK_MATERIAL].map((m) => m.customProgramCacheKey()));
    expect(new Set(keys).size).toBe(3);
    const versions = SHARED.map((m) => m.version);
    keyWorldShaders();
    expect(SHARED.map((m) => m.version)).toEqual(versions);
  });

  it.each([
    ['el mundo', () => buildWorld({}, DEFAULT_AVATAR).dispose()],
    ['la escena del mundo', () => prepareWorldScene(new THREE.Scene(), {} as THREE.WebGLRenderer, new THREE.Fog(0xffffff))],
    ['un fondo de isla', () => buildIslandBackdrop('tiempo').dispose()],
    ['el paisaje detrás del personaje', () => buildIslandScenery('ciudad').dispose()],
    ['la vitrina de la tienda', () => shopPreview(SHOP_IDS[0]!).create().dispose()],
  ])('%s fija las claves antes de dibujar', (_name, enter) => {
    unkeyed();
    enter();
    expect(keyed()).toBe(true);
  });

  it('en el mundo armado, cada shader propio distinto tiene su propia clave (el próximo no puede volver a chocar)', () => {
    const world = buildWorld(Object.fromEntries(['ciudad', 'movimiento', 'mente', 'digital', 'tiempo', 'vida', 'vinculos'].map((id) => [id, 'abierta'])), DEFAULT_AVATAR);
    const hooks = new Map<THREE.Material['onBeforeCompile'], Set<string>>();
    world.root.traverse((o) => {
      const own = (o as THREE.Mesh).material;
      for (const m of Array.isArray(own) ? own : own ? [own] : []) {
        if (m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) continue;
        const keys = hooks.get(m.onBeforeCompile) ?? new Set<string>();
        keys.add(asHermes(() => m.customProgramCacheKey()));
        hooks.set(m.onBeforeCompile, keys);
      }
    });
    world.dispose();
    expect(hooks.size).toBeGreaterThanOrEqual(2);
    const all = [...hooks.values()].flatMap((keys) => [...keys]);
    expect(all).not.toContain(HERMES);
    // Una clave por shader, y ninguna repetida entre shaders distintos.
    expect([...hooks.values()].every((keys) => keys.size === 1)).toBe(true);
    expect(new Set(all).size).toBe(hooks.size);
  });

  it('las copias de la vitrina llevan las claves del mundo aunque se armen antes que él', () => {
    unkeyed();
    const keys = new Set<string>();
    for (const id of SHOP_IDS) {
      const frame = shopPreview(id).create();
      frame.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if ((o as THREE.Mesh).isMesh && m && !Array.isArray(m) && m !== LIGHT_MATERIAL && m !== FOLIAGE_MATERIAL) keys.add(asHermes(() => m.customProgramCacheKey()));
      });
      frame.dispose();
    }
    const world = asHermes(() => SHARED.map((m) => m.customProgramCacheKey()));
    for (const k of world) expect(keys).toContain(k);
  });
});

/* ---------- El mosaico de la plaza de la Torre ---------- */

interface Face {
  y: number;
  color: string;
  tri: THREE.Vector2[];
}

/** Caras hacia arriba de las mallas de `root` cerca de (cx, cz), con su color sin el brillo aleatorio de cada bloque. */
function upFaces(root: THREE.Object3D, cx: number, cz: number, radius: number, ys: [number, number]): Face[] {
  const faces: Face[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const pos = g.attributes.position as THREE.BufferAttribute;
    const nor = g.attributes.normal as THREE.BufferAttribute;
    const col = g.attributes.color as THREE.BufferAttribute | undefined;
    if (!col) return;
    const index = g.index;
    const count = index ? index.count : pos.count;
    const at = (i: number) => (index ? index.getX(i) : i);
    for (let t = 0; t < count; t += 3) {
      const v = [at(t), at(t + 1), at(t + 2)];
      if (v.some((i) => nor.getY(i) < 0.99)) continue;
      const p = v.map((i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
      if (p.some((q) => Math.hypot(q.x - cx, q.z - cz) > radius || q.y < ys[0] || q.y > ys[1])) continue;
      const c = [col.getX(v[0]!), col.getY(v[0]!), col.getZ(v[0]!)];
      const top = Math.max(...c, 1e-6);
      faces.push({ y: p[0]!.y, color: c.map((x) => (x / top).toFixed(2)).join(','), tri: p.map((q) => new THREE.Vector2(q.x, q.z)) });
    }
  });
  return faces;
}

/** Dos triángulos se pisan (más que un borde compartido): no hay eje que los separe. */
function overlap(a: THREE.Vector2[], b: THREE.Vector2[]): boolean {
  for (const tri of [a, b]) {
    for (let i = 0; i < 3; i++) {
      const p = tri[i]!;
      const q = tri[(i + 1) % 3]!;
      const axis = new THREE.Vector2(q.y - p.y, p.x - q.x).normalize();
      const span = (t: THREE.Vector2[]) => t.map((v) => v.dot(axis));
      const sa = span(a);
      const sb = span(b);
      if (Math.max(...sa) <= Math.min(...sb) + 1e-4 || Math.max(...sb) <= Math.min(...sa) + 1e-4) return false;
    }
  }
  return true;
}

describe('mosaico de la plaza de la Torre', () => {
  it('ningún color comparte plano con otro donde se pisan (no titilan entre sí)', () => {
    const island = buildIslandBackdrop('tiempo');
    const faces = upFaces(island.root, 2.4, 3.6, 3.3, [0.05, 0.1]);
    island.dispose();
    expect(new Set(faces.map((f) => f.color)).size).toBeGreaterThanOrEqual(4);
    const fights: string[] = [];
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length; j++) {
        const a = faces[i]!;
        const b = faces[j]!;
        if (Math.abs(a.y - b.y) < 1e-4 && a.color !== b.color && overlap(a.tri, b.tri)) fights.push(`${a.y.toFixed(3)}: ${a.color} / ${b.color}`);
      }
    }
    expect([...new Set(fights)]).toEqual([]);
  });
});
