import * as THREE from 'three';

/*
 * Todo el mundo está hecho de cajas. Para que corra en un Android barato, las
 * cajas que no se mueven se juntan en UNA sola malla por isla (y por persona,
 * una por parte del cuerpo), con el color guardado en cada vértice: cero
 * texturas y muy pocas llamadas de dibujo.
 */

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const U_POS = UNIT.getAttribute('position').array as Float32Array;
const U_NOR = UNIT.getAttribute('normal').array as Float32Array;
/** Caras de la caja en el orden de BoxGeometry: +x, -x, +y, -y, +z, -z (4 vértices cada una). */
const FACE_IDX = [0, 2, 1, 2, 3, 1];
const BOTTOM = 3;

/** Material único de todos los bloques: colores por vértice. */
export const BLOCK_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Los materiales compartidos se marcan para no liberarlos al desarmar un mundo. */
BLOCK_MATERIAL.userData.shared = true;

const tmp = new THREE.Color();
const rot = new THREE.Matrix4();
const euler = new THREE.Euler();

export interface BatchOptions {
  /** Variación de tono por bloque (0.05 = ±5 %), para que no se vea plano. */
  jitter?: number;
  /** Semilla de la variación: el mismo mundo sale igual en cada celular. */
  seed?: number;
  /**
   * La cámara siempre mira desde arriba: la cara de abajo de cada caja nunca se ve.
   * Omitirla ahorra un sexto de los vértices.
   */
  skipBottom?: boolean;
  /** 0..1: lleva los colores hacia el gris (islas dormidas). */
  grey?: number;
}

/** Arreglo de floats que crece solo (más rápido que push en Hermes). */
class Floats {
  data: Float32Array;
  n = 0;
  constructor(cap: number) {
    this.data = new Float32Array(cap);
  }
  reserve(extra: number) {
    if (this.n + extra <= this.data.length) return;
    const next = new Float32Array(Math.max(this.data.length * 2, this.n + extra));
    next.set(this.data.subarray(0, this.n));
    this.data = next;
  }
}

export class BlockBatch {
  private readonly pos = new Floats(24 * 3 * 32);
  private readonly nor = new Floats(24 * 3 * 32);
  private readonly col = new Floats(24 * 3 * 32);
  private idx = new Uint32Array(36 * 32);
  private nIdx = 0;
  private count = 0;
  private readonly jitter: number;
  private readonly skipBottom: boolean;
  private readonly grey: number;
  private rand: () => number;

  constructor(opts: BatchOptions = {}) {
    this.jitter = opts.jitter ?? 0;
    this.skipBottom = opts.skipBottom ?? false;
    this.grey = opts.grey ?? 0;
    this.rand = seeded(opts.seed ?? 11);
  }

  /**
   * Caja de w×h×d apoyada en `y` (como en el prototipo), centrada en x,z.
   * `rotY` la gira sobre su eje vertical.
   */
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, rotY = 0): this {
    return this.boxC(w, h, d, color, x, y + h / 2, z, 0, rotY, 0);
  }

  /** Caja centrada en (cx, cy, cz) y girada en los tres ejes (radianes). */
  boxC(w: number, h: number, d: number, color: string, cx: number, cy: number, cz: number, rx = 0, ry = 0, rz = 0): this {
    tmp.set(color);
    if (this.grey > 0) {
      const l = tmp.r * 0.3 + tmp.g * 0.55 + tmp.b * 0.15;
      tmp.r += (l - tmp.r) * this.grey;
      tmp.g += (l - tmp.g) * this.grey;
      tmp.b += (l - tmp.b) * this.grey;
    }
    const j = this.jitter > 0 ? 1 + (this.rand() * 2 - 1) * this.jitter : 1;
    const rotated = rx !== 0 || ry !== 0 || rz !== 0;
    const e = rot.makeRotationFromEuler(euler.set(rx, ry, rz)).elements;
    const faces = this.skipBottom && !rotated ? 5 : 6;
    const verts = faces * 4;
    this.pos.reserve(verts * 3);
    this.nor.reserve(verts * 3);
    this.col.reserve(verts * 3);
    if (this.nIdx + faces * 6 > this.idx.length) {
      const next = new Uint32Array(Math.max(this.idx.length * 2, this.nIdx + faces * 6));
      next.set(this.idx.subarray(0, this.nIdx));
      this.idx = next;
    }
    const P = this.pos.data;
    const N = this.nor.data;
    const C = this.col.data;
    let o = this.pos.n;
    for (let f = 0; f < 6; f++) {
      if (f === BOTTOM && faces === 5) continue;
      const base = this.count;
      for (let k = 0; k < 4; k++) {
        const i = (f * 4 + k) * 3;
        let vx = U_POS[i]! * w;
        let vy = U_POS[i + 1]! * h;
        let vz = U_POS[i + 2]! * d;
        let nx = U_NOR[i]!;
        let ny = U_NOR[i + 1]!;
        let nz = U_NOR[i + 2]!;
        if (rotated) {
          const ax = vx;
          const ay = vy;
          vx = e[0]! * ax + e[4]! * ay + e[8]! * vz;
          vy = e[1]! * ax + e[5]! * ay + e[9]! * vz;
          vz = e[2]! * ax + e[6]! * ay + e[10]! * vz;
          const bx = nx;
          const by = ny;
          nx = e[0]! * bx + e[4]! * by + e[8]! * nz;
          ny = e[1]! * bx + e[5]! * by + e[9]! * nz;
          nz = e[2]! * bx + e[6]! * by + e[10]! * nz;
        }
        P[o] = cx + vx;
        P[o + 1] = cy + vy;
        P[o + 2] = cz + vz;
        N[o] = nx;
        N[o + 1] = ny;
        N[o + 2] = nz;
        // La base de cada caja un poco más oscura: sombra suave "horneada".
        const s = (U_POS[i + 1]! < 0 ? 0.82 : 1) * j;
        C[o] = Math.min(1, tmp.r * s);
        C[o + 1] = Math.min(1, tmp.g * s);
        C[o + 2] = Math.min(1, tmp.b * s);
        o += 3;
        this.count += 1;
      }
      for (const q of FACE_IDX) this.idx[this.nIdx++] = base + q;
    }
    this.pos.n = o;
    this.nor.n = o;
    this.col.n = o;
    return this;
  }

  get isEmpty(): boolean {
    return this.count === 0;
  }

  /** Vértices acumulados (para medir el peso de cada isla). */
  get vertices(): number {
    return this.count;
  }

  build(opts: { castShadow?: boolean; receiveShadow?: boolean; material?: THREE.Material } = {}): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos.data.slice(0, this.pos.n), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor.data.slice(0, this.nor.n), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col.data.slice(0, this.col.n), 3));
    const idx = this.idx.subarray(0, this.nIdx);
    geo.setIndex(this.count > 65535 ? new THREE.BufferAttribute(idx.slice(), 1) : new THREE.BufferAttribute(Uint16Array.from(idx), 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, opts.material ?? BLOCK_MATERIAL);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}

/* ---------- Cajas sueltas (las que brillan, se mueven o son transparentes) ---------- */

export const BOX = new THREE.BoxGeometry(1, 1, 1);
const materials = new Map<string, THREE.Material>();

export interface SolidOptions {
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  basic?: boolean;
  castShadow?: boolean;
}

/** Material compartido por clave; si `unique` es true se crea uno propio (para animarlo). */
export function material(color: string, opts: SolidOptions = {}, unique = false): THREE.Material {
  const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.opacity ?? ''}|${opts.basic ? 1 : 0}`;
  const cached = unique ? undefined : materials.get(key);
  if (cached) return cached;
  const transparent = opts.opacity !== undefined && opts.opacity < 1;
  const mat = opts.basic
    ? new THREE.MeshBasicMaterial({ color, transparent, opacity: opts.opacity ?? 1, depthWrite: !transparent })
    : new THREE.MeshLambertMaterial({
        color,
        transparent,
        opacity: opts.opacity ?? 1,
        emissive: opts.emissive ?? '#000000',
        emissiveIntensity: opts.emissiveIntensity ?? 0,
      });
  if (!unique) {
    mat.userData.shared = true;
    materials.set(key, mat);
  }
  return mat;
}

export function solid(
  w: number,
  h: number,
  d: number,
  color: string,
  x: number,
  y: number,
  z: number,
  parent: THREE.Object3D,
  opts: SolidOptions & { unique?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(BOX, material(color, opts, opts.unique));
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  m.castShadow = opts.castShadow ?? false;
  m.receiveShadow = true;
  m.userData.shared = true;
  parent.add(m);
  return m;
}

/** Generador pseudoaleatorio con semilla: el mundo sale igual en cada celular. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function shade(hex: string, k: number): string {
  return `#${tmp.set(hex).multiplyScalar(k).getHexString()}`;
}

/* ---------- Sombra suave bajo los pies ---------- */

let blobTexture: THREE.DataTexture | null = null;
let blobMaterial: THREE.MeshBasicMaterial | null = null;
const BLOB_GEO = new THREE.PlaneGeometry(1, 1);

/**
 * Círculo oscuro y difuminado que va en el suelo bajo una persona. Cuesta casi
 * nada (no usa mapas de sombra) y da la sensación de que pisa el piso.
 */
export function blobShadow(size: number): THREE.Mesh {
  if (!blobTexture || !blobMaterial) {
    const n = 64;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
        const a = Math.max(0, 1 - d);
        const i = (y * n + x) * 4;
        data[i] = 20;
        data[i + 1] = 30;
        data[i + 2] = 50;
        data[i + 3] = Math.round(255 * a * a);
      }
    }
    blobTexture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    blobTexture.needsUpdate = true;
    blobMaterial = new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, opacity: 0.45, depthWrite: false });
    blobMaterial.userData.shared = true;
    blobMaterial.polygonOffset = true;
    blobMaterial.polygonOffsetFactor = -2;
  }
  const m = new THREE.Mesh(BLOB_GEO, blobMaterial);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(size, size, 1);
  m.position.y = 0.012;
  m.renderOrder = 1;
  m.userData.shared = true;
  return m;
}

/**
 * Junta en una malla por material todas las mallas de `roots` tal como están
 * posadas (relativas al padre de cada raíz). Sirve para dibujar de lejos a los
 * vecinos quietos con una sola llamada en vez de ~12 por persona.
 */
export function mergeMeshes(roots: readonly THREE.Object3D[]): THREE.Mesh[] {
  const groups = new Map<THREE.Material, { geo: THREE.BufferGeometry; matrix: THREE.Matrix4; order: number }[]>();
  for (const root of roots) {
    const parent = root.parent;
    root.removeFromParent();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const list = groups.get(mesh.material) ?? [];
      list.push({ geo: mesh.geometry, matrix: mesh.matrixWorld.clone(), order: mesh.renderOrder });
      groups.set(mesh.material, list);
    });
    parent?.add(root);
  }
  const out: THREE.Mesh[] = [];
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const [mat, list] of groups) {
    const names = Object.keys(list[0]!.geo.attributes);
    let verts = 0;
    let idx = 0;
    for (const { geo } of list) {
      verts += geo.attributes.position!.count;
      idx += geo.index ? geo.index.count : geo.attributes.position!.count;
    }
    const attrs: Record<string, Float32Array> = {};
    for (const name of names) attrs[name] = new Float32Array(verts * list[0]!.geo.attributes[name]!.itemSize);
    const index = new Uint32Array(idx);
    let vo = 0;
    let io = 0;
    for (const { geo, matrix } of list) {
      nm.getNormalMatrix(matrix);
      const count = geo.attributes.position!.count;
      for (const name of names) {
        const src = geo.attributes[name] as THREE.BufferAttribute;
        const dst = attrs[name]!;
        const size = src.itemSize;
        for (let i = 0; i < count; i++) {
          if (name === 'position' || name === 'normal') {
            v.fromBufferAttribute(src, i);
            if (name === 'position') v.applyMatrix4(matrix);
            else v.applyMatrix3(nm).normalize();
            dst[(vo + i) * 3] = v.x;
            dst[(vo + i) * 3 + 1] = v.y;
            dst[(vo + i) * 3 + 2] = v.z;
          } else {
            for (let c = 0; c < size; c++) dst[(vo + i) * size + c] = src.array[i * size + c]!;
          }
        }
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) index[io++] = vo + geo.index.getX(i);
      else for (let i = 0; i < count; i++) index[io++] = vo + i;
      vo += count;
    }
    const geo = new THREE.BufferGeometry();
    for (const name of names) geo.setAttribute(name, new THREE.BufferAttribute(attrs[name]!, list[0]!.geo.attributes[name]!.itemSize));
    geo.setIndex(new THREE.BufferAttribute(vo > 65535 ? index : Uint16Array.from(index), 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = list[0]!.order;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    out.push(mesh);
  }
  return out;
}

/** Libera la memoria gráfica de un personaje u objeto que ya no se usa. */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData.shared) mesh.geometry.dispose();
  });
}

/** Recursos de una escena completa: conserva los canónicos y libera también los buffers de instancias. */
export function disposeOwned(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.userData.shared) geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!material.userData.shared) materials.add(material);
    }
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
