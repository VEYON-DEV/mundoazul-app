import * as THREE from 'three';
import { BOX } from './blocks';
import { C, type Kit, type Pt } from './kit';

/*
 * Esfera de Poder de cada isla, sobre su pedestal. Crece con el avance:
 *  dormida     pequeña, gris y quieta
 *  activa      brilla del color de la isla y gira despacio
 *  fortalecida más grande y con un anillo
 *  avanzada    + chispas que la orbitan
 *  maestra     grande, dorada, con halo y un rayo de luz hacia el cielo
 * Los cambios de estado se ven como una transición suave.
 */

const ORB_GEO = new THREE.IcosahedronGeometry(1, 0);
const RING_GEO = new THREE.TorusGeometry(1, 0.07, 6, 28);
const HALO_GEO = new THREE.IcosahedronGeometry(1, 1);
const BEAM_GEO = new THREE.CylinderGeometry(0.35, 0.6, 30, 10, 1, true).translate(0, 15, 0);
const GREY = new THREE.Color('#AEB7C6');
const GOLD = new THREE.Color('#FCD34D');
const SPARKS = 8;
/** Altura de la cara de arriba del pedestal. */
const TOP = 1.72;

const LOOK = [
  { scale: 0.55, glow: 0, spin: 0 },
  { scale: 0.8, glow: 0.55, spin: 0.5 },
  { scale: 1.0, glow: 0.7, spin: 0.7 },
  { scale: 1.1, glow: 0.85, spin: 0.9 },
  { scale: 1.4, glow: 1.0, spin: 1.1 },
] as const;

const additive = (color: THREE.Color, opacity: number, side: THREE.Side = THREE.FrontSide) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side });

/** Pedestal + esfera; escucha el avance de la isla por los ganchos del kit. */
export function powerSphere(k: Kit, at: Pt, color: string, locked: boolean) {
  const [x, z] = at;
  const tint = new THREE.Color(color);
  // Pedestal escalonado de piedra con una franja del color de la isla.
  k.b.box(2.6, 0.3, 2.6, C.stone, x, 0, z).box(1.9, 0.3, 1.9, '#DCE3EE', x, 0.3, z).box(0.9, 0.9, 0.9, C.stone, x, 0.6, z);
  k.b.box(1.3, 0.22, 1.3, locked ? '#AEB7C6' : color, x, 1.5, z);
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) k.b.box(0.22, 0.22, 0.22, '#FCD34D', x + dx * 1.05, 0.3, z + dz * 1.05);

  const g = new THREE.Group();
  g.position.set(x, TOP, z);
  k.g.add(g);
  const mat = new THREE.MeshLambertMaterial({ color: GREY.clone(), emissive: GREY.clone(), emissiveIntensity: 0 });
  const orb = new THREE.Mesh(ORB_GEO, mat);
  orb.castShadow = true;
  const ring = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: tint.clone().lerp(GOLD, 0.35) }));
  const halo = new THREE.Mesh(HALO_GEO, additive(tint.clone(), 0.22));
  const beam = new THREE.Mesh(BEAM_GEO, additive(GOLD.clone(), 0.3, THREE.DoubleSide));
  beam.position.y = -TOP + 0.1;
  const sparks = new THREE.InstancedMesh(BOX, new THREE.MeshBasicMaterial({ color: tint.clone().lerp(new THREE.Color('#FFFFFF'), 0.5) }), SPARKS);
  sparks.frustumCulled = false;
  for (const m of [orb, ring, halo, beam, sparks]) {
    m.userData.shared = true;
    m.userData.ownMaterial = true;
    m.visible = m === orb;
    g.add(m);
  }

  let level = 0;
  let scale = LOOK[0].scale;
  let spin = 0;
  const m4 = new THREE.Matrix4();
  const paint = () => {
    const gold = level === 4;
    const c = level === 0 ? GREY : gold ? GOLD : tint;
    mat.color.copy(c);
    mat.emissive.copy(c);
    mat.emissiveIntensity = LOOK[level]!.glow;
    (halo.material as THREE.MeshBasicMaterial).color.copy(gold ? GOLD : tint);
    (halo.material as THREE.MeshBasicMaterial).opacity = gold ? 0.2 : 0.14;
    ring.visible = level >= 2;
    sparks.visible = level >= 3;
    halo.visible = level >= 1;
    beam.visible = gold;
  };
  paint();

  k.onProgress((p) => {
    const next = locked ? 0 : Math.max(0, Math.min(4, p.level));
    if (next === level) return;
    level = next;
    paint();
  });

  k.anims.push((dt, t) => {
    const look = LOOK[level]!;
    scale += (look.scale - scale) * Math.min(1, dt * 2.5);
    spin += dt * look.spin;
    const bob = level > 0 ? Math.sin(t * 1.6) * 0.12 : 0;
    const y = scale + 0.3 + bob;
    orb.scale.setScalar(scale);
    orb.position.y = y;
    orb.rotation.set(level > 0 ? Math.sin(t * 0.5) * 0.25 : 0, spin, 0);
    if (halo.visible) {
      halo.position.y = y;
      halo.scale.setScalar(scale * (level === 4 ? 1.6 : 1.4) * (1 + Math.sin(t * 2.2) * 0.04));
    }
    if (ring.visible) {
      ring.position.y = y;
      ring.scale.setScalar(scale * 1.55);
      ring.rotation.set(Math.PI / 2 + Math.sin(t * 0.7) * 0.35, 0, t * 0.8);
    }
    if (sparks.visible) {
      for (let i = 0; i < SPARKS; i++) {
        const a = t * 1.3 + (i / SPARKS) * Math.PI * 2;
        const r = scale * 2.0;
        const s = 0.13 + (i % 3) * 0.03;
        m4.makeScale(s, s, s).setPosition(Math.cos(a) * r, y + Math.sin(a * 2 + i) * 0.5, Math.sin(a) * r);
        sparks.setMatrixAt(i, m4);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
    if (beam.visible) (beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 1.8) * 0.05;
  });
}
