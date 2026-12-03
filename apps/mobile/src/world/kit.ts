import type { AvatarConfig, ShopItemId } from '@mundoazul/shared';
import * as THREE from 'three';
import { BLOCK_MATERIAL, BOX, BlockBatch, material, mergeMeshes, seeded, shade, solid } from './blocks';
import { buildPerson, neighborConfig, type PersonRig } from './person';
import { type Activity, PersonAnimator } from './person-anim';

/*
 * Piezas comunes de todas las islas: base, árboles, bancas, faroles, puestos,
 * casas, edificios, fuentes, portal, vecinos… Cada isla (islands/*.ts) solo
 * dice qué va dónde. Todo lo fijo va a una malla por isla (BlockBatch); lo que
 * se enciende o florece con la Esfera de Poder va a mallas por nivel.
 */

/* ---------- Medidas del mundo ---------- */

/** Dirección desde la que mira la cámara. */
export const VIEW = new THREE.Vector3(0.45, 0.6, 0.66).normalize();
/** Eje a lo largo del cual van las islas en fila. */
export const RIGHT = new THREE.Vector3(VIEW.z, 0, -VIEW.x).normalize();
/** Portal de cada isla temática (local): en la orilla que da a la cámara. */
export const PORTAL_AT = new THREE.Vector3(8.4, 0, 11.0);
/** Donde te espera tu personaje, junto al portal. */
export const AT_PORTAL: Pt = [PORTAL_AT.x - 1.3, PORTAL_AT.z + 1.4];

/** Paleta común. */
export const C = {
  wood: '#A0703F',
  woodDark: '#6B4228',
  trunk: '#7A4E2D',
  metal: '#2B3A55',
  stone: '#C9D3E3',
  stoneDark: '#9DAFC8',
  glass: '#BFE6F5',
  cream: '#FFF4E0',
  white: '#FFFFFF',
  soil: '#8B5A3C',
  water: '#6CC3EE',
  green: '#2E9E5B',
  green2: '#4CBF6A',
  sand: '#E9D3A6',
  lampOff: '#CDD3DC',
  lampOn: '#FFE9A8',
  petals: ['#F28AB0', '#FCD34D', '#FFFFFF', '#C38BE8', '#E5484D', '#F59E0B'],
  flags: ['#E5484D', '#FCD34D', '#2E9E5B', '#3B6FD8', '#F28AB0', '#FFFFFF'],
} as const;

/** Cultivos de huerto (cada uno dibuja sobre una cama de 0.3 m de alto). */
export type CropKind = 'lechuga' | 'zanahoria' | 'tomate' | 'maiz' | 'zapallo';
export const CROPS: Record<CropKind, (b: BlockBatch, x: number, z: number) => void> = {
  lechuga: (b, x, z) => b.box(0.34, 0.22, 0.34, '#5DBB4C', x, 0.3, z).box(0.22, 0.1, 0.22, '#7ED36A', x, 0.52, z),
  zanahoria: (b, x, z) => b.box(0.14, 0.08, 0.14, '#F28C28', x, 0.3, z).box(0.06, 0.26, 0.06, '#4CAF50', x, 0.38, z),
  tomate: (b, x, z) =>
    b.box(0.05, 0.9, 0.05, '#8B6236', x, 0.3, z).box(0.3, 0.45, 0.3, '#3E9B48', x, 0.5, z).box(0.12, 0.12, 0.12, '#E5484D', x + 0.12, 0.62, z + 0.1).box(0.1, 0.1, 0.1, '#E5484D', x - 0.1, 0.8, z - 0.08),
  maiz: (b, x, z) => b.box(0.08, 1.3, 0.08, '#7CB342', x, 0.3, z).box(0.3, 0.05, 0.08, '#8BC34A', x, 0.9, z).box(0.1, 0.24, 0.1, '#FCD34D', x + 0.08, 1.0, z),
  zapallo: (b, x, z) => b.box(0.42, 0.3, 0.42, '#F28C28', x, 0.3, z).box(0.06, 0.1, 0.06, '#5B8C3A', x, 0.6, z),
};

/* ---------- Recorridos ---------- */

export type Pt = readonly [number, number];

export interface Loop {
  segs: { a: Pt; b: Pt; l: number; s: number }[];
  len: number;
}

/** Recorrido cerrado; con dos puntos va y vuelve. */
export function makeLoop(pts: readonly Pt[]): Loop {
  const segs: Loop['segs'] = [];
  let len = 0;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, l, s: len });
    len += l;
  });
  return { segs, len };
}

const SAMPLE = { x: 0, z: 0, dx: 1, dz: 0 };
/** Punto del recorrido a la distancia s. Devuelve siempre el mismo objeto (sin basura). */
export function sample(loop: Loop, s0: number): typeof SAMPLE {
  const s = ((s0 % loop.len) + loop.len) % loop.len;
  for (const sg of loop.segs) {
    if (s <= sg.s + sg.l) {
      const t = sg.l > 0 ? (s - sg.s) / sg.l : 0;
      SAMPLE.x = sg.a[0] + (sg.b[0] - sg.a[0]) * t;
      SAMPLE.z = sg.a[1] + (sg.b[1] - sg.a[1]) * t;
      SAMPLE.dx = sg.b[0] - sg.a[0];
      SAMPLE.dz = sg.b[1] - sg.a[1];
      return SAMPLE;
    }
  }
  const first = loop.segs[0]!;
  SAMPLE.x = first.a[0];
  SAMPLE.z = first.a[1];
  return SAMPLE;
}

export function lerpAngle(a: number, b: number, k: number): number {
  const d = ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return a + d * k;
}


export interface Mover {
  loop: Loop;
  v: number;
  s: number;
  ang: number;
}

/** Hacia dónde mira quien está en ese punto del recorrido. */
function headingAt(loop: Loop, s: number): number {
  const q = sample(loop, s);
  return Math.atan2(q.dx, q.dz);
}

/** Avanza por su recorrido y gira suave hacia donde va. */
export function advance(m: Mover, dt: number, turn = 6): typeof SAMPLE {
  m.s += m.v * dt;
  const q = sample(m.loop, m.s);
  m.ang = lerpAngle(m.ang, Math.atan2(q.dx, q.dz), Math.min(1, dt * turn));
  return q;
}

/* ---------- Personas ---------- */

export interface Walker extends Mover {
  rig: PersonRig;
  anim: PersonAnimator;
}

export interface Npc {
  anim: PersonAnimator;
  root: THREE.Object3D;
}

export function walk(w: Walker, dt: number) {
  const q = advance(w, dt);
  w.anim.activity = 'walk';
  w.anim.update(dt, w.s * (w.rig.cane ? 5.2 : 6.2));
  w.rig.root.position.set(q.x, 0, q.z);
  w.rig.root.rotation.y = w.ang;
}

let personSeed = 0;

/* ---------- Materiales compartidos ---------- */

/** Viento en las copas de los árboles: el mismo material para todas las islas. */
export const windTime = { value: 0 };
export const FOLIAGE_MATERIAL = (() => {
  const m = BLOCK_MATERIAL.clone();
  m.userData.shared = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = clamp((position.y - 0.9) * 0.05, 0.0, 0.14);
        transformed.x += sin(uWind * 1.5 + position.x * 0.35 + position.z * 0.2) * sway;
        transformed.z += cos(uWind * 1.2 + position.z * 0.3) * sway * 0.6;`,
      );
  };
  return m;
})();

/**
 * Faroles, letreros y ventanas encendidas de todo el mundo: un solo material
 * que brilla del color de cada bloque; su intensidad sigue la hora.
 */
export const LIGHT_MATERIAL = (() => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#FFFFFF', emissiveIntensity: 0.25 });
  m.userData.shared = true;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;',
    );
  };
  return m;
})();

/** Cubitos del remolino del portal: sin sombreado, siempre brillantes. */
const SWIRL_MATERIAL = new THREE.MeshBasicMaterial({ vertexColors: true });
SWIRL_MATERIAL.userData.shared = true;

/** Nubes que tapan las islas dormidas. */
const CLOUD_MATERIAL = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.9 });
CLOUD_MATERIAL.userData.shared = true;

/* ---------- Lo que se anima y lo que crece con el avance ---------- */

export interface AnimEnv {
  /** 0 = día, 1 = noche. */
  night: number;
  /** La isla es la que se está mirando. */
  active: boolean;
  /** Cámara en coordenadas de la isla. */
  camLocal: THREE.Vector3;
}
export type Anim = (dt: number, t: number, env: AnimEnv) => void;

/** Lo que ve cada isla del avance: el nivel de su esfera (0 dormida … 4 maestra) y lo comprado. */
export interface ProgressView {
  level: number;
  owned: ReadonlySet<ShopItemId>;
}

/** Lo que cada isla le dice al mundo sobre sí misma. */
export interface IslandLayout {
  /** Centro de interés (local, con altura): ahí mira la cámara dentro de la isla. */
  heart: readonly [number, number, number];
  /** Distancia de la cámara dentro de la isla. */
  insideDist: number;
  /** Isla temática: camino de tu personaje desde el portal hasta su sitio. Ciudad: su paseo. */
  route: Pt[];
  /** Pedestal de la Esfera de Poder. */
  orb?: Pt;
}

export interface KitOptions {
  seed: number;
  /** Color de la isla (detalles, banderas, esfera). */
  color: string;
  /** Isla dormida: colores grises, sin luces encendidas ni gente. */
  sleeping?: boolean;
  /** Tu ciudad: todas las luces van encendidas (su avance son las compras). */
  home?: boolean;
}

/** Transforma coordenadas locales de una pieza girada a coordenadas de la isla. */
export function place(x: number, z: number, r: number) {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
}

const M4 = new THREE.Matrix4();

export type IslandBuilder = (k: Kit) => IslandLayout;

export class Kit {
  /** Todo lo fijo de la isla (o, dentro de `group`, lo de ese grupo). */
  b: BlockBatch;
  /** Copas de árboles (se mecen con el viento). */
  fol: BlockBatch;
  /** Donde van las cosas sueltas (chorros, objetos que se mueven). */
  private host: THREE.Object3D;
  private glowOverride: BlockBatch | null = null;
  /** Vecinos: se animan solo si la isla es la que se mira. */
  readonly crowd = new THREE.Group();
  readonly walkers: Walker[] = [];
  readonly npcs: Npc[] = [];
  readonly anims: Anim[] = [];
  readonly hooks: ((p: ProgressView) => void)[] = [];
  readonly rand: () => number;
  readonly half: number;
  private readonly glows: BlockBatch[] = [];
  private readonly decos: BlockBatch[] = [];
  private lights = 0;
  /** Los vecinos quietos juntos en una sola malla, para verlos de lejos. */
  private statues: THREE.Mesh[] = [];
  private farView = false;

  constructor(
    readonly g: THREE.Group,
    readonly size: number,
    private readonly opts: KitOptions,
  ) {
    const grey = opts.sleeping ? 0.55 : 0;
    this.b = new BlockBatch({ jitter: 0.06, seed: opts.seed, skipBottom: true, grey });
    this.fol = new BlockBatch({ jitter: 0.1, seed: opts.seed + 7, grey });
    this.rand = seeded(opts.seed * 13 + 5);
    this.half = size / 2;
    this.host = g;
  }

  get color(): string {
    return this.opts.color;
  }

  rnd(a: number, b: number): number {
    return a + this.rand() * (b - a);
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rand() * list.length)]!;
  }

  /** Luces que se encienden con el nivel de la esfera (0 = siempre). */
  glow(level: number): BlockBatch {
    return this.glowOverride ?? (this.glows[level] ??= new BlockBatch({ skipBottom: true }));
  }

  /** Adornos (flores, banderines…) que aparecen con el nivel de la esfera. */
  deco(level: number): BlockBatch {
    const grey = this.opts.sleeping ? 0.55 : 0;
    return (this.decos[level] ??= new BlockBatch({ jitter: 0.08, seed: this.opts.seed + level * 3, skipBottom: true, grey }));
  }

  /** Nivel de la próxima luz: en tu ciudad todas prendidas; en las islas se reparten de 0 a 4. */
  autoLevel(): number {
    if (this.opts.sleeping) return -1;
    if (this.opts.home) return 0;
    return this.lights++ % 5;
  }

  onProgress(fn: (p: ProgressView) => void) {
    this.hooks.push(fn);
  }

  /** Agrega un objeto suelto a la isla (o al grupo que se está armando). */
  add(obj: THREE.Object3D) {
    this.host.add(obj);
  }

  /**
   * Arma con las piezas comunes un grupo aparte que se puede mostrar u ocultar
   * (por ejemplo, lo que compras para tu casa). Empieza oculto.
   */
  group(draw: () => void): THREE.Group {
    const g = new THREE.Group();
    const prev = { b: this.b, fol: this.fol, host: this.host, glow: this.glowOverride };
    const b = new BlockBatch({ jitter: 0.05, seed: this.opts.seed + this.hooks.length, skipBottom: true });
    const fol = new BlockBatch({ jitter: 0.08, seed: this.opts.seed + 3 });
    const glow = new BlockBatch({ skipBottom: true });
    this.b = b;
    this.fol = fol;
    this.host = g;
    this.glowOverride = glow;
    try {
      draw();
    } finally {
      this.b = prev.b;
      this.fol = prev.fol;
      this.host = prev.host;
      this.glowOverride = prev.glow;
    }
    if (!b.isEmpty) g.add(b.build());
    if (!fol.isEmpty) g.add(fol.build({ material: FOLIAGE_MATERIAL }));
    if (!glow.isEmpty) g.add(glow.build({ castShadow: false, receiveShadow: false, material: LIGHT_MATERIAL }));
    g.visible = false;
    this.g.add(g);
    return g;
  }

  /** Arma las mallas de la isla y deja listo el encendido por niveles. */
  finish() {
    this.g.add(this.b.build());
    if (!this.fol.isEmpty) this.g.add(this.fol.build({ material: FOLIAGE_MATERIAL }));
    const tier = (batch: BlockBatch | undefined, level: number, mat: THREE.Material) => {
      if (!batch || batch.isEmpty) return;
      const mesh = batch.build({ castShadow: false, receiveShadow: mat === BLOCK_MATERIAL, material: mat });
      mesh.visible = level === 0;
      this.g.add(mesh);
      if (level > 0) this.onProgress((p) => (mesh.visible = p.level >= level));
    };
    this.glows.forEach((batch, level) => tier(batch, level, LIGHT_MATERIAL));
    this.decos.forEach((batch, level) => tier(batch, level, BLOCK_MATERIAL));
    this.g.add(this.crowd);
    if (this.npcs.length > 1) {
      this.statues = mergeMeshes(this.npcs.map((n) => n.root));
      for (const m of this.statues) {
        m.visible = false;
        this.crowd.add(m);
      }
    }
  }

  /** De lejos (carrusel) los vecinos quietos son una sola malla en su pose; de cerca, cada uno se anima. */
  setFar(far: boolean) {
    if (far === this.farView || !this.statues.length) return;
    this.farView = far;
    for (const m of this.statues) m.visible = far;
    for (const n of this.npcs) n.root.visible = !far;
  }

  /** Los vecinos quietos se están dibujando como una sola malla (no hace falta animarlos). */
  get far(): boolean {
    return this.farView;
  }

  /* ---------- Suelo ---------- */

  /** Isla flotante: acantilado en capas, borde de pasto, flores y rocas. */
  base(top: string, patch: string) {
    const { b, size: s, half: h } = this;
    const r = () => this.rand();
    b.box(s, 0.9, s, '#9B6B43', 0, -1.1, 0);
    b.box(s, 1.0, s, '#B98552', 0, -2.1, 0);
    b.box(s - 0.4, 1.0, s - 0.4, '#8E8A84', 0, -3.1, 0);
    b.box(s + 1.6, 0.3, s + 1.6, '#EED9A4', 0, -3.25, 0);
    b.box(s, 0.25, s, top, 0, -0.25, 0);
    // Borde de pasto que cuelga un poco: se ve más natural que un corte recto.
    for (let i = 0; i < s * 3; i++) {
      const side = i % 4;
      const t = r() * s - h;
      const px = side === 0 ? -h - 0.05 : side === 1 ? h + 0.05 : t;
      const pz = side === 2 ? -h - 0.05 : side === 3 ? h + 0.05 : t;
      b.box(0.5 + r() * 0.6, 0.25 + r() * 0.3, 0.5 + r() * 0.6, top, px, -0.35 - r() * 0.2, pz);
    }
    // Rocas en el acantilado.
    for (let i = 0; i < s * 2.2; i++) {
      const side = Math.floor(r() * 4);
      const t = r() * s - h;
      const sz = 0.7 + r() * 0.7;
      const px = side === 0 ? -h - 0.2 : side === 1 ? h + 0.2 : t;
      const pz = side === 2 ? -h - 0.2 : side === 3 ? h + 0.2 : t;
      b.box(sz, sz, sz, r() > 0.6 ? '#A8754A' : r() > 0.5 ? '#C99460' : '#9C978F', px, -3 + r() * 2.2, pz);
    }
    // Manchas de pasto y matas cerca del borde (los caminos van por dentro).
    for (let i = 0; i < s * 1.6; i++) {
      const gx = Math.floor(r() * (s - 2)) - h + 1.5;
      const gz = Math.floor(r() * (s - 2)) - h + 1.5;
      b.box(1, 0.03, 1, patch, gx, 0, gz);
    }
    this.rimFlowers(b, s * 1.6);
  }

  /** Flores y matitas en la franja del borde. */
  private rimFlowers(b: BlockBatch, n: number) {
    const h = this.half;
    for (let i = 0; i < n; i++) {
      const edge = h - 0.5 - this.rand() * 1.3;
      const a = this.rand() * Math.PI * 2;
      const fx = Math.max(-edge, Math.min(edge, Math.cos(a) * h));
      const fz = Math.max(-edge, Math.min(edge, Math.sin(a) * h));
      if (this.rand() < 0.6) this.flower(b, fx, fz);
      else b.box(0.3, 0.16, 0.3, '#5AAE4E', fx, 0, fz).box(0.18, 0.12, 0.18, '#6CC05C', fx + 0.08, 0.14, fz - 0.05);
    }
  }

  flower(b: BlockBatch, x: number, z: number, color = this.pick(C.petals)) {
    b.box(0.06, 0.18, 0.06, '#3E9B48', x, 0, z);
    b.box(0.16, 0.12, 0.16, color, x, 0.18, z);
  }

  /** Más flores en el borde a partir de cierto nivel de la esfera. */
  bloom(level: number, n = this.size * 1.4) {
    if (!this.opts.sleeping) this.rimFlowers(this.deco(level), n);
  }

  /** Camino, plaza o franja plana. */
  ground(x: number, z: number, w: number, d: number, color: string, y = 0) {
    this.b.box(w, 0.05, d, color, x, y, z);
  }

  /** Piso de baldosas a cuadros. */
  tiles(x: number, z: number, w: number, d: number, c1: string, c2: string, tile = 1) {
    const nx = Math.round(w / tile);
    const nz = Math.round(d / tile);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        this.b.box(tile, 0.05, tile, (i + j) % 2 ? c1 : c2, x - w / 2 + (i + 0.5) * tile, 0, z - d / 2 + (j + 0.5) * tile);
      }
    }
  }

  /** Estanque con borde de piedra. */
  pond(x: number, z: number, w: number, d: number) {
    const b = this.b;
    b.box(w, 0.06, d, '#4FAEE0', x, -0.02, z);
    b.box(w - 0.8, 0.02, d - 0.8, C.water, x, 0.04, z);
    for (const sz of [-1, 1]) b.box(w + 0.5, 0.25, 0.35, C.stoneDark, x, 0, z + (sz * (d + 0.15)) / 2);
    for (const sx of [-1, 1]) b.box(0.35, 0.25, d + 0.15, C.stoneDark, x + (sx * (w + 0.15)) / 2, 0, z);
  }

  /* ---------- Plantas ---------- */

  tree(x: number, z: number, h = 1.8, c1: string = C.green, c2: string = C.green2, fruit?: string) {
    // Tronco en la malla fija; la copa en la de follaje, que se mece con el viento.
    const f = this.fol;
    this.b.box(0.34, h, 0.34, C.trunk, x, 0, z).box(0.5, 0.2, 0.5, C.woodDark, x, 0, z);
    f.box(1.6, 1.2, 1.6, c1, x, h - 0.2, z);
    f.box(1.2, 0.5, 1.2, shade(c1, 0.9), x, h - 0.45, z);
    f.box(1.1, 0.8, 1.1, c2, x, h + 1.0, z);
    f.box(0.55, 0.55, 0.55, c2, x + 0.6, h + 0.45, z + 0.5);
    f.box(0.5, 0.45, 0.5, c1, x - 0.62, h + 0.25, z - 0.4);
    f.box(0.45, 0.4, 0.45, shade(c2, 1.08), x + 0.1, h + 1.75, z - 0.1);
    if (fruit) {
      for (const p of [[0.5, 0.3, 0.8], [-0.82, 0.6, 0.2], [0.2, 0.9, -0.82], [0.82, 0.2, -0.3], [-0.3, 0.1, 0.82]] as const) {
        f.box(0.2, 0.2, 0.2, fruit, x + p[0], h - 0.2 + p[1], z + p[2]);
      }
    }
  }

  /** Pino escalonado. */
  pine(x: number, z: number, h = 2.6, c = '#2F7D4A') {
    this.b.box(0.3, h * 0.4, 0.3, C.trunk, x, 0, z);
    for (let k = 0; k < 4; k++) {
      const w = 1.8 - k * 0.42;
      this.fol.box(w, h * 0.22, w, k % 2 ? shade(c, 1.12) : c, x, h * 0.3 + k * h * 0.2, z);
    }
  }

  /** Palmera del malecón. */
  palm(x: number, z: number, h = 2.8) {
    for (let k = 0; k < 5; k++) this.b.box(0.26, h / 5, 0.26, k % 2 ? '#9A6A43' : C.trunk, x + k * 0.05, (k * h) / 5, z);
    const f = this.fol;
    const top = h - 0.1;
    f.box(0.5, 0.3, 0.5, '#3E9B48', x + 0.25, top, z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) f.box(dx ? 1.6 : 0.4, 0.12, dz ? 1.6 : 0.4, '#4CAF50', x + 0.25 + dx * 0.8, top + 0.12, z + dz * 0.8);
  }

  bush(x: number, z: number, c = '#5AAE4E', bloom = '#F28AB0') {
    this.b.box(0.8, 0.55, 0.8, c, x, 0, z).box(0.25, 0.2, 0.25, bloom, x + 0.2, 0.55, z + 0.1);
  }

  /** Seto recto. */
  hedge(x: number, z: number, w: number, d: number, h = 0.9, c = '#3F8F4A') {
    this.b.box(w, h, d, c, x, 0, z).box(w + 0.06, 0.12, d + 0.06, shade(c, 1.12), x, h - 0.06, z);
  }

  /** Cantero de flores: con nivel, aparece cuando la esfera llega a ese nivel. */
  flowerBed(x: number, z: number, w: number, d: number, level = 0) {
    const b = level > 0 ? this.deco(level) : this.b;
    b.box(w, 0.22, d, '#B5835A', x, 0, z).box(w - 0.2, 0.06, d - 0.2, C.soil, x, 0.2, z);
    for (let fx = -w / 2 + 0.35; fx < w / 2 - 0.2; fx += 0.4) {
      for (let fz = -d / 2 + 0.35; fz < d / 2 - 0.2; fz += 0.4) this.flower(b, x + fx, z + fz);
    }
  }

  /** Cama de cultivo con una fila de plantas a lo largo de x. */
  bed(x: number, z: number, len: number, crop: CropKind) {
    this.b.box(len, 0.3, 1.1, '#8B5A3C', x, 0, z).box(len - 0.2, 0.04, 0.9, '#6B4228', x, 0.28, z);
    for (let px = x - len / 2 + 0.4; px < x + len / 2 - 0.2; px += 0.55) CROPS[crop](this.b, px, z);
  }

  /* ---------- Muebles de la calle ---------- */

  /** Banca de madera (asiento a 0.22 m); `sitters` vecinos sentados en ella. */
  bench(x: number, z: number, r = 0, sitters = 0, activity: Activity = 'sit') {
    const at = place(x, z, r);
    for (const lx of [-0.55, 0.55]) {
      const [px, pz] = at(lx, 0);
      this.b.box(0.08, 0.2, 0.36, C.metal, px, 0, pz, r);
    }
    const [sx, sz] = at(0, 0);
    this.b.box(1.3, 0.06, 0.4, C.wood, sx, 0.2, sz, r);
    const [bx, bz] = at(0, -0.2);
    this.b.box(1.3, 0.3, 0.06, C.wood, bx, 0.32, bz, r);
    const seats = sitters === 1 ? [0] : sitters === 2 ? [-0.33, 0.33] : [];
    for (const lx of seats) {
      const [px, pz] = at(lx, 0.02);
      this.npc(px, pz, r, activity);
    }
  }

  /** Farol: la luz se prende con el nivel de la esfera. */
  lamp(x: number, z: number, level = this.autoLevel()) {
    this.b.box(0.18, 0.2, 0.18, C.metal, x, 0, z).box(0.1, 1.9, 0.1, C.metal, x, 0, z).box(0.34, 0.06, 0.34, C.metal, x, 1.9, z);
    this.b.box(0.38, 0.06, 0.38, C.metal, x, 2.24, z).box(0.08, 0.1, 0.08, C.metal, x, 2.3, z);
    this.light(0.28, 0.28, 0.28, x, 1.96, z, level);
  }

  /** Farolito de papel colgado de un poste. */
  lantern(x: number, z: number, color: string, level = this.autoLevel()) {
    this.b.box(0.1, 1.7, 0.1, C.woodDark, x, 0, z).box(0.6, 0.08, 0.08, C.woodDark, x + 0.25, 1.62, z);
    this.b.box(0.03, 0.2, 0.03, C.metal, x + 0.5, 1.42, z);
    this.light(0.3, 0.36, 0.3, x + 0.5, 1.06, z, level, color);
  }

  /** Caja que se enciende: apagada en la malla fija y prendida en la malla de su nivel. */
  light(w: number, h: number, d: number, x: number, y: number, z: number, level: number, on: string = C.lampOn, off: string = C.lampOff) {
    this.b.box(w, h, d, off, x, y, z);
    if (level >= 0) this.glow(level).box(w + 0.03, h + 0.03, d + 0.03, on, x, y - 0.015, z);
  }

  /** Banderines de colores entre dos postes. */
  bunting(x1: number, z1: number, x2: number, z2: number, level = 3, h = 2.2) {
    const b = this.deco(level);
    b.box(0.1, h, 0.1, C.woodDark, x1, 0, z1).box(0.1, h, 0.1, C.woodDark, x2, 0, z2);
    const len = Math.hypot(x2 - x1, z2 - z1);
    const r = Math.atan2(x2 - x1, z2 - z1) - Math.PI / 2;
    const n = Math.max(3, Math.floor(len / 0.45));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const sag = Math.sin(t * Math.PI) * 0.45;
      b.box(0.26, 0.3, 0.03, C.flags[i % C.flags.length]!, x1 + (x2 - x1) * t, h - 0.32 - sag, z1 + (z2 - z1) * t, r);
    }
  }

  /** Cerco de madera recto (eje x o z) con un hueco opcional para la puerta. */
  fence(x1: number, z1: number, x2: number, z2: number, color: string = C.white, gap?: readonly [number, number]) {
    const alongX = Math.abs(z2 - z1) < 0.01;
    const a0 = alongX ? Math.min(x1, x2) : Math.min(z1, z2);
    const a1 = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
    const inGap = (a: number) => Boolean(gap && a > gap[0] && a < gap[1]);
    for (let a = a0; a <= a1 + 0.01; a += 0.4) {
      if (!inGap(a)) this.b.box(0.1, 0.5, 0.1, color, alongX ? a : x1, 0, alongX ? z1 : a);
    }
    const rails: [number, number][] = gap ? [[a0, gap[0]], [gap[1], a1]] : [[a0, a1]];
    for (const [r0, r1] of rails) {
      if (r1 - r0 < 0.1) continue;
      const m = (r0 + r1) / 2;
      const l = r1 - r0;
      this.b.box(alongX ? l : 0.06, 0.07, alongX ? 0.06 : l, color, alongX ? m : x1, 0.36, alongX ? z1 : m);
    }
  }

  /** Puesto de mercado con toldo a rayas; vendedora detrás y, si se pide, un cliente delante. */
  stall(x: number, z: number, awning: string, goods: readonly string[], r = 0, people: 0 | 1 | 2 = 1) {
    const at = place(x, z, r);
    const box = (w: number, h: number, d: number, c: string, lx: number, y: number, lz: number) => {
      const [px, pz] = at(lx, lz);
      this.b.box(w, h, d, c, px, y, pz, r);
    };
    box(1.6, 0.7, 0.8, C.wood, 0, 0, 0);
    for (const gx of [-0.75, 0.75]) box(0.08, 1.6, 0.08, C.woodDark, gx, 0, -0.35);
    for (let i = 0; i < 6; i++) box(0.3, 0.08, 1.1, i % 2 ? awning : C.white, -0.75 + i * 0.3, 1.6, -0.05);
    goods.forEach((c, i) => box(0.22, 0.2, 0.22, c, -0.5 + i * 0.33, 0.7, 0.1));
    if (people >= 1) {
      const [px, pz] = at(0, -0.8);
      this.npc(px, pz, r, 'talk', this.rand() < 0.5);
    }
    if (people >= 2) {
      const [px, pz] = at(0.1, 0.85);
      this.npc(px, pz, r + Math.PI, 'talk');
    }
  }

  /* ---------- Construcciones ---------- */

  /** Casita de techo escalonado con puerta al frente (+z local). */
  house(x: number, z: number, w: number, d: number, wall: string, roof: string, r = 0) {
    const at = place(x, z, r);
    const box = (bw: number, bh: number, bd: number, c: string, lx: number, y: number, lz: number) => {
      const [px, pz] = at(lx, lz);
      this.b.box(bw, bh, bd, c, px, y, pz, r);
    };
    box(w, 1.6, d, wall, 0, 0, 0);
    box(w + 0.3, 0.3, d + 0.3, roof, 0, 1.6, 0);
    box(w - 0.5, 0.3, d - 0.5, roof, 0, 1.9, 0);
    box(Math.max(0.4, w - 1.2), 0.3, Math.max(0.4, d - 1.2), roof, 0, 2.2, 0);
    box(0.5, 0.95, 0.06, C.trunk, 0, 0, d / 2 + 0.02);
    for (const sx of [-1, 1]) {
      const [px, pz] = at((sx * w) / 3.2, d / 2 + 0.03);
      this.light(0.45, 0.45, 0.05, px, 0.72, pz, this.autoLevel(), '#FFE7A0', C.glass);
    }
  }

  /** Edificio con ventanas en sus cuatro lados (algunas se encienden de noche) y, si se pide, puerta al frente (+z). */
  building(x: number, z: number, w: number, d: number, h: number, wall: string, roof: string, opts: { glass?: string; door?: string } = {}) {
    const b = this.b;
    const glass = opts.glass ?? C.glass;
    b.box(w, h, d, wall, x, 0, z);
    b.box(w + 0.2, 0.25, d + 0.2, roof, x, h, z);
    if (opts.door) b.box(0.9, 1.4, 0.08, opts.door, x, 0, z + d / 2 + 0.02);
    const rows = Math.max(1, Math.floor((h - 0.7) / 1.15));
    for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const span = nz ? w : d;
      const cols = Math.max(1, Math.floor(span / 0.85));
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const a = -span / 2 + ((col + 0.5) * span) / cols;
          const wx = nz ? x + a : x + (nx * w) / 2 + nx * 0.02;
          const wz = nz ? z + (nz * d) / 2 + nz * 0.02 : z + a;
          const ww = nz ? 0.42 : 0.06;
          const wd = nz ? 0.06 : 0.42;
          const y = 0.75 + row * 1.15;
          if (opts.door && row === 0 && nz === 1 && Math.abs(a) < 0.85) continue;
          if (row > 0 && this.rand() < 0.45) this.light(ww, 0.55, wd, wx, y, wz, this.autoLevel(), '#FFE7A0', glass);
          else b.box(ww, 0.55, wd, glass, wx, y, wz);
        }
      }
    }
  }

  /**
   * Letrero de píxeles en un plano vertical que mira hacia +z local (girado r).
   * `rows` de arriba abajo; cada letra es un color de `pal`, '.' es vacío.
   */
  pixels(rows: readonly string[], pal: Record<string, string>, x: number, y: number, z: number, px: number, r = 0, level?: number, depth = 0.06) {
    const at = place(x, z, r);
    const w = rows[0]!.length;
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = pal[row[i]!];
        if (!c) continue;
        const [qx, qz] = at((i - (w - 1) / 2) * px, 0);
        const qy = y + (rows.length - 1 - j) * px;
        if (level === undefined) this.b.box(px, px, depth, c, qx, qy, qz, r);
        else if (level >= 0) this.glow(level).box(px, px, depth, c, qx, qy, qz, r);
        else this.b.box(px, px, depth, C.lampOff, qx, qy, qz, r);
      }
    });
  }

  /** Glorieta de seis columnas con techo escalonado. */
  gazebo(x: number, z: number, roof: string, roof2: string) {
    const b = this.b;
    b.box(3.8, 0.3, 3.8, C.stone, x, 0, z).box(3.8, 0.3, 3.8, C.stone, x, 0, z, Math.PI / 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.box(0.2, 2.2, 0.2, C.white, x + Math.cos(a) * 1.6, 0.3, z + Math.sin(a) * 1.6);
    }
    [3.8, 3.0, 2.0, 1.0].forEach((w, i) => b.box(w, 0.3, w, i % 2 ? roof2 : roof, x, 2.5 + i * 0.3, z, (i * Math.PI) / 8));
  }

  /** Pileta con chorros de agua animados. */
  fountain(x: number, z: number, s = 1, stone = '#E2A3BC', accent = '#C23A6B') {
    const b = this.b;
    b.box(1.9 * s, 0.4, 1.9 * s, stone, x, 0.0, z);
    b.box(1.5 * s, 0.06, 1.5 * s, '#7CC8F2', x, 0.4, z);
    b.box(0.35 * s, 1.0, 0.35 * s, stone, x, 0.4, z);
    b.box(0.9 * s, 0.2, 0.9 * s, accent, x, 1.4, z);
    this.jets(x, 1.62, z, 8, 0.65 * s);
  }

  /** Gotas que saltan en círculo (una sola malla instanciada). */
  jets(x: number, y: number, z: number, n: number, reach: number) {
    const im = new THREE.InstancedMesh(BOX, material('#9AD6F5', { emissive: '#7CC8F2', emissiveIntensity: 0.25 }), n);
    im.position.set(x, y, z);
    im.updateMatrix();
    im.matrixAutoUpdate = false;
    im.frustumCulled = false;
    im.userData.shared = true;
    this.host.add(im);
    this.anims.push((_dt, t) => {
      if (!im.parent?.visible) return;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const ph = (t * 1.4 + i / n) % 1;
        M4.makeScale(0.12, 0.12, 0.12).setPosition(Math.cos(a) * ph * reach, Math.sin(ph * Math.PI) * 0.5 - ph * 0.6, Math.sin(a) * ph * reach);
        im.setMatrixAt(i, M4);
      }
      im.instanceMatrix.needsUpdate = true;
    });
  }

  /** Humo de chimenea o vapor de una olla: bolitas que suben y se deshacen. */
  puffs(x: number, y: number, z: number, n = 4) {
    const im = new THREE.InstancedMesh(BOX, material('#F4F6FA', { opacity: 0.85 }), n);
    im.position.set(x, y, z);
    im.updateMatrix();
    im.matrixAutoUpdate = false;
    im.frustumCulled = false;
    im.userData.shared = true;
    this.host.add(im);
    this.anims.push((_dt, t) => {
      for (let i = 0; i < n; i++) {
        const ph = (t * 0.35 + i / n) % 1;
        const s = 0.18 + ph * 0.35;
        M4.makeScale(s, s, s).setPosition(Math.sin(t + i * 2) * 0.12 + ph * 0.3, ph * 1.6, Math.cos(t * 0.7 + i) * 0.1);
        im.setMatrixAt(i, M4);
      }
      im.instanceMatrix.needsUpdate = true;
    });
  }

  /** Nubes quietas sobre una isla dormida (una sola malla semitransparente). */
  cloudCover() {
    const cb = new BlockBatch({ jitter: 0.03, seed: this.opts.seed + 99 });
    const h = this.half;
    for (let i = 0; i < 16; i++) {
      const cx = this.rnd(-h + 3, h - 3);
      const cz = this.rnd(-h + 3, h - 3);
      const cy = this.rnd(1.5, 4.5);
      const k = this.rnd(1.1, 1.8);
      cb.box(4.4 * k, 1.8 * k, 3.6 * k, '#FFFFFF', cx, cy, cz);
      cb.box(2.6 * k, 1.2 * k, 2.4 * k, '#FFFFFF', cx + 1.4 * k, cy + 1.2 * k, cz - 0.4);
      cb.box(2.2 * k, 1.0 * k, 2.6 * k, '#F2F6FC', cx - 1.6 * k, cy + 0.6 * k, cz + 0.6);
    }
    this.g.add(cb.build({ castShadow: false, receiveShadow: false, material: CLOUD_MATERIAL }));
  }

  /** Portal de entrada a la isla (gris y cerrado si la isla duerme). */
  portal(color: string, locked: boolean): THREE.Group {
    const gp = new THREE.Group();
    gp.position.copy(PORTAL_AT);
    this.g.add(gp);
    const col = locked ? '#AEB7C6' : color;
    const frame = new BlockBatch();
    frame.box(4.4, 0.25, 1.6, '#E9D3A6', 0, 0, 0.2);
    frame.box(0.6, 3.6, 0.6, col, -1.5, 0.25, 0);
    frame.box(0.6, 3.6, 0.6, col, 1.5, 0.25, 0);
    frame.box(3.6, 0.6, 0.6, col, 0, 3.85, 0);
    gp.add(frame.build());
    solid(0.5, 0.5, 0.5, '#FCD34D', 0, 4.45, 0, gp, { emissive: '#F2B233', emissiveIntensity: locked ? 0 : 0.6 });
    const inner = new THREE.Color(col).lerp(new THREE.Color('#FFFFFF'), 0.4);
    solid(2.4, 3.6, 0.08, `#${inner.getHexString()}`, 0, 0.25, 0, gp, { basic: true, opacity: locked ? 0.25 : 0.72 });
    if (!locked) {
      // Remolino de cubitos brillantes: una sola malla que gira.
      const sb = new BlockBatch();
      for (let k = 0; k < 10; k++) {
        const rr = 0.35 + (k % 3) * 0.3;
        sb.box(0.16, 0.16, 0.16, k % 2 ? '#FFFFFF' : '#FFF1B8', Math.cos(k) * rr, Math.sin(k) * rr * 1.3 - 0.08, 0);
      }
      const swirl = sb.build({ castShadow: false, receiveShadow: false, material: SWIRL_MATERIAL });
      swirl.matrixAutoUpdate = true;
      swirl.position.set(0, 2.05, 0.12);
      gp.add(swirl);
      this.anims.push((_dt, t) => (swirl.rotation.z = t * 1.6));
    }
    return gp;
  }

  /* ---------- Gente y cosas que se mueven ---------- */

  /** Vecino quieto haciendo algo: conversando, sentado, leyendo, con el celular… */
  npc(x: number, z: number, rotY: number, activity: Activity, senior = true, extra: Partial<AvatarConfig> = {}): Npc {
    const rig = buildPerson({ ...neighborConfig(this.rand, senior), ...extra });
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = rotY;
    this.crowd.add(rig.root);
    const anim = new PersonAnimator(rig, { activity, elder: senior, seed: ++personSeed });
    // Ya en su pose (sentado, leyendo…) aunque su isla todavía no se anime.
    anim.update(1);
    const n = { anim, root: rig.root };
    this.npcs.push(n);
    return n;
  }

  /** Vecino que pasea por un recorrido. */
  walker(pts: readonly Pt[], v: number, s0: number, senior = true, cane = false, extra: Partial<AvatarConfig> = {}): Walker {
    const rig = buildPerson({ ...neighborConfig(this.rand, senior), ...extra }, { cane });
    this.crowd.add(rig.root);
    const loop = makeLoop(pts);
    const w: Walker = { rig, anim: new PersonAnimator(rig, { activity: 'walk', elder: senior, seed: ++personSeed }), loop, v, s: s0 * loop.len, ang: 0 };
    w.ang = headingAt(loop, w.s);
    walk(w, 0);
    this.walkers.push(w);
    return w;
  }

  /** Objeto que recorre un camino (autos, patos, bicis…) mientras la isla se ve. */
  mover(obj: THREE.Object3D, pts: readonly Pt[], v: number, s0: number, y = 0): Mover {
    this.host.add(obj);
    const loop = makeLoop(pts);
    const m: Mover = { loop, v, s: s0 * loop.len, ang: headingAt(loop, s0 * loop.len) };
    const step = (dt: number) => {
      const q = advance(m, dt);
      obj.position.set(q.x, y, q.z);
      obj.rotation.y = m.ang;
    };
    step(0);
    this.anims.push(step);
    return m;
  }
}

/** Grupo con una malla de bloques armada por `draw` (autos, botes, animalitos…). */
export function blockGroup(draw: (b: BlockBatch) => void, opts: { castShadow?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const b = new BlockBatch({ skipBottom: true });
  draw(b);
  g.add(b.build({ castShadow: opts.castShadow ?? false, receiveShadow: false }));
  return g;
}

/** Auto de bloques. */
export function car(color: string): THREE.Group {
  return blockGroup((b) => {
    b.box(0.55, 0.35, 1.0, color, 0, 0.12, 0);
    b.box(0.5, 0.3, 0.55, '#DFF3FB', 0, 0.47, -0.05);
    b.box(0.52, 0.06, 0.58, color, 0, 0.77, -0.05);
    for (const p of [[-0.29, 0.32], [0.29, 0.32], [-0.29, -0.32], [0.29, -0.32]] as const) b.box(0.08, 0.22, 0.22, '#1B1B1B', p[0], 0.02, p[1]);
  });
}
