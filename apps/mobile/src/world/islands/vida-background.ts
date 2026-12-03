import * as THREE from 'three';
import { BlockBatch, seeded } from '../blocks';
import { type Kit, LIGHT_MATERIAL } from '../kit';
import { farms } from './vida-background-farms';
import { terrain } from './vida-background-land';
import { groves } from './vida-background-trees';
import { village } from './vida-background-village';

/*
 * Fondo del Jardín de la Vida: lo que se ve detrás de la casa de campo y el
 * invernadero, al otro lado de un canal. Una ladera de bancales con parcelas,
 * acequias, olivares y caseríos; la bahía con su pueblo, iglesia y veleros; las
 * lomas con su aldea y ermita y, al final, los montes.
 *
 * Va aparte de la isla: sus propias mallas, su propio azar y sin sombras, así
 * no mueve nada de lo cercano; en el carrusel se oculta. Se arma en coordenadas propias, giradas un poco
 * respecto de la cámara para que el sol de la tarde pegue de costado en muros
 * y tejados; el origen es la esquina del fondo de la isla.
 */

const ORIGIN = new THREE.Vector3(-15, 0, -15);
/** Giro del fondo: casi de frente a la cámara, con los costados al sol. */
const TURN = 0.38;

export function vidaBackground(k: Kit) {
  const b = new BlockBatch({ jitter: 0.05, seed: 907, skipBottom: true });
  const lit = new BlockBatch({ skipBottom: true });
  const rand = seeded(4111);
  terrain(b, rand);
  farms(b, lit, rand);
  village(b, lit, rand);
  groves(b, rand);
  const g = new THREE.Group();
  g.name = 'vida-fondo';
  g.position.copy(ORIGIN);
  g.rotation.y = TURN;
  g.updateMatrix();
  g.matrixAutoUpdate = false;
  g.add(b.build({ castShadow: false, receiveShadow: false }));
  if (!lit.isEmpty) g.add(lit.build({ castShadow: false, receiveShadow: false, material: LIGHT_MATERIAL }));
  k.add(g);
  // En el carrusel se ven las islas vecinas, que quedarían encima de este paisaje: solo se ve desde dentro.
  k.anims.push(() => {
    g.visible = !k.far;
  });
}
