import type * as THREE from 'three';
import { FOLIAGE_MATERIAL, LIGHT_MATERIAL } from './kit';

/*
 * three reutiliza un programa de shader cuando dos materiales dan la misma
 * clave, y la clave de un material con onBeforeCompile es, por defecto, el texto
 * de esa función. Hermes (el motor del celular) no guarda el código fuente y
 * da el mismo texto para estas dos funciones (comprobado en el celular): las
 * copas con viento y las luces del mundo
 * quedaban con un solo programa, el de las copas (se crean antes y se dibujan
 * primero), y letreros, ventanas y la esfera del reloj se mecían con el viento,
 * cruzando sus marcos, cristales y agujas. En la computadora el texto de cada
 * función es distinto y no pasaba.
 *
 * Cada material con shader propio lleva aquí su clave fija. Se llama antes de
 * dibujar o copiar estos materiales: al armar el mundo y preparar su escena, al
 * armar los fondos de isla y la vitrina de la tienda. Llamarla de nuevo no hace
 * nada.
 */

/** Sube la versión si cambia el shader de alguno: los programas se rehacen. */
const KEYS: readonly (readonly [THREE.Material, string])[] = [
  [FOLIAGE_MATERIAL, 'mundo:copas-viento:v1'],
  [LIGHT_MATERIAL, 'mundo:luces-tinte:v1'],
];

export function keyWorldShaders(): void {
  for (const [material, key] of KEYS) {
    if (material.customProgramCacheKey() === key) continue;
    material.customProgramCacheKey = () => key;
    // Si ya se dibujó con la clave anterior, three vuelve a elegir su programa.
    material.needsUpdate = true;
  }
}
