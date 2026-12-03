import * as THREE from 'three';
import type { Pt } from './kit';

/*
 * Marcas en el piso de cada estación: un círculo donde se para tu personaje.
 * La elegida toma el color de la isla y late despacio. Solo se ven estando
 * dentro de la isla.
 */

const RING_GEO = new THREE.RingGeometry(0.8, 1.02, 40).rotateX(-Math.PI / 2);
const DISC_GEO = new THREE.CircleGeometry(0.8, 40).rotateX(-Math.PI / 2);
const WHITE = new THREE.Color('#FFFFFF');
/** Sobre veredas y baldosas (0.05 de alto) sin pelear con ellas. */
const LIFT = 0.075;

export interface StationPads {
  group: THREE.Group;
  update(t: number, selected: number | null): void;
}

export function stationPads(spots: readonly Pt[], color: string): StationPads {
  const group = new THREE.Group();
  group.visible = false;
  const tint = new THREE.Color(color);
  const pads = spots.map(([x, z]) => {
    const ring = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.95, depthWrite: false }));
    const disc = new THREE.Mesh(DISC_GEO, new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.22, depthWrite: false }));
    // La geometría es común a todas las islas; los materiales son de cada marca y se liberan con el mundo.
    ring.userData.shared = true;
    disc.userData.shared = true;
    const pad = new THREE.Group();
    pad.position.set(x, LIFT, z);
    pad.add(disc, ring);
    group.add(pad);
    return { pad, ring: ring.material, disc: disc.material };
  });

  return {
    group,
    update(t, selected) {
      pads.forEach((p, i) => {
        const on = i === selected;
        const pulse = on ? 1 + Math.sin(t * 3) * 0.08 : 1;
        p.pad.scale.set(pulse, 1, pulse);
        p.ring.color.copy(on ? tint : WHITE);
        p.disc.opacity = on ? 0.42 : 0.22;
      });
    },
  };
}
