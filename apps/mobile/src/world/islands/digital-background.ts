import * as THREE from 'three';
import { type Kit, LIGHT_MATERIAL, VIEW } from '../kit';
import { Coast } from './digital-background-coast';
import { landmarks } from './digital-background-landmarks';
import { terrain } from './digital-background-terrain';
import { town } from './digital-background-town';

/*
 * Fondo de Ciudad Digital: la otra orilla de la bahía, más allá del barrio de
 * la isla. Un promontorio de acantilados con su mirador redondo, el estrecho
 * por donde el agua se abre al horizonte con veleros cada vez más chicos, y el
 * barrio de la costa que sube en terrazas desde el malecón hasta la iglesia,
 * con lomas de olivares y cipreses detrás. Se ve por encima de las casas de la
 * plaza sin tapar nada de lo cercano.
 *
 * Va en dos mallas propias (la fija y la de ventanas que brillan), sin sombras
 * y en un grupo que se oculta en el carrusel: no consume el azar del kit ni
 * cambia la variación de color de la isla.
 */
export function digitalBackground(k: Kit, asleep: boolean) {
  const c = new Coast(asleep);
  terrain(c);
  town(c);
  landmarks(c);
  // El marco de la otra orilla mira como la cámara de la isla: x a la derecha de la pantalla, z hacia la cámara.
  const group = new THREE.Group();
  group.rotation.y = Math.atan2(VIEW.x, VIEW.z);
  group.updateMatrix();
  group.matrixAutoUpdate = false;
  group.add(c.b.build({ castShadow: false, receiveShadow: false }));
  if (c.lit !== c.b && !c.lit.isEmpty) group.add(c.lit.build({ castShadow: false, receiveShadow: false, material: LIGHT_MATERIAL }));
  k.add(group);
  // En el carrusel se ven las islas vecinas, que quedarían encima de esta orilla: solo se ve desde dentro.
  k.anims.push(() => (group.visible = !k.far));
}
