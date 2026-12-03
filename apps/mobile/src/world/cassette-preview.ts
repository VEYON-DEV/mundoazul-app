import * as THREE from 'three';
import type { MusicTrackId } from '../lib/music/music-choice';
import type { PreviewSource } from '../lib/previews/types';
import { BlockBatch, disposeOwned, shade } from './blocks';

/*
 * El casete de la música, en 3D: carcasa azul oscuro con sus tornillos, la
 * etiqueta del color de la canción, la ventana con los dos carretes y la cinta,
 * y abajo la boca por donde pasa la cinta. Se dibuja una vez por canción en el
 * renderizador de vistas previas (una imagen fija, sin un lienzo vivo más) y se
 * mira un poco de costado y desde arriba, para que se lea su grosor.
 *
 * Medidas en centímetros, como un casete de verdad (10 × 6,3 × 1,2).
 */

/** Sube la versión si cambia cómo se ve: las imágenes guardadas se rehacen. */
const VERSION = 2;

/** Color de la etiqueta de cada canción (también el de su punto en la lista). */
export const CASSETTE_LABEL: Record<MusicTrackId, string> = {
  wanderlust: '#F2B233',
  carefree: '#F28AB0',
  childhood: '#4CBF6A',
  'electric-dreams': '#38BDF8',
  snowfall: '#E6EEFF',
  'a-kind-of-hope': '#C38BE8',
};

const SHELL = '#2B3A55';
const EDGE = '#22304A';
const WINDOW = '#16213A';
const TAPE = '#5A3A26';
const HUB = '#F3F6FC';
const SCREW = '#C9D3E3';
const PAPER = '#FFF4E0';
const INK = '#46597D';

const W = 10;
const H = 6.3;
const D = 1.2;
const FRONT = D / 2;
/** Centro de la ventana y de los carretes. */
const REEL_Y = 0.45;
const REEL_X = 1.75;

/** Cuánto del cuadro ocupa el casete de ancho: deja aire para que no toque los bordes. */
const FILL = 0.9;
/** Desde dónde se mira: un poco a la derecha y desde arriba. */
const VIEW = new THREE.Vector3(Math.sin(0.42), Math.sin(0.32), Math.cos(0.42)).normalize();

export function cassettePreview(track: MusicTrackId): PreviewSource {
  return {
    key: `cassette:${track}:v${VERSION}`,
    exposure: 1,
    create() {
      const root = new THREE.Group();
      root.add(shell(CASSETTE_LABEL[track]));
      for (const side of [-1, 1] as const) root.add(reel(side, side < 0 ? 0.72 : 0.5));
      const scene = new THREE.Scene();
      scene.add(root, ...lights());
      return { scene, camera: frame(root), dispose: () => disposeOwned(root) };
    },
  };
}

/** Carcasa, etiqueta, ventana, tornillos y la boca de abajo, en una sola malla de bloques. */
function shell(label: string): THREE.Mesh {
  const b = new BlockBatch();
  b.boxC(W, H, D, SHELL, 0, 0, 0);
  // La boca de abajo, más gruesa, con los agujeros por donde pasa la cinta.
  b.boxC(6.4, 1.3, D + 0.16, EDGE, 0, -H / 2 + 0.65, 0);
  for (const x of [-2.2, -0.7, 0.7, 2.2]) b.boxC(0.5, 0.5, 0.04, WINDOW, x, -H / 2 + 0.6, FRONT + 0.1);
  // La etiqueta, con su franja clara para el título y dos renglones escritos.
  b.boxC(9, 4.1, 0.04, label, 0, 0.75, FRONT + 0.02);
  b.boxC(8.4, 0.95, 0.03, PAPER, 0, 2.15, FRONT + 0.05);
  b.boxC(6.2, 0.14, 0.02, INK, -0.6, 2.3, FRONT + 0.07);
  b.boxC(4.4, 0.14, 0.02, INK, -1.5, 1.98, FRONT + 0.07);
  b.boxC(8.4, 0.16, 0.03, shade(label, 0.8), 0, -0.95, FRONT + 0.05);
  // La ventana: un marco algo más oscuro que la etiqueta y el fondo por donde se ven los carretes.
  b.boxC(5.6, 1.9, 0.03, shade(label, 0.72), 0, REEL_Y, FRONT + 0.05);
  b.boxC(5.2, 1.6, 0.03, WINDOW, 0, REEL_Y, FRONT + 0.07);
  // Los tornillos de arriba pisan la esquina de la etiqueta: asoman 1 mm por delante de ella.
  for (const [x, y] of [[-4.5, 2.75], [4.5, 2.75], [-4.5, -2.75], [4.5, -2.75], [0, -1.75]] as const) b.boxC(0.34, 0.34, 0.04, SCREW, x, y, FRONT + 0.03);
  return b.build({ castShadow: false, receiveShadow: false });
}

/** Un carrete visto por la ventana: la cinta enrollada, el centro blanco con sus dientes y su hueco. */
function reel(side: -1 | 1, tape: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(side * REEL_X, REEL_Y, FRONT + 0.1);
  const disc = (r: number, depth: number, color: string, z: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 28), new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = Math.PI / 2;
    m.position.z = z;
    g.add(m);
  };
  disc(tape, 0.04, TAPE, 0);
  disc(0.42, 0.06, HUB, 0.04);
  disc(0.16, 0.02, WINDOW, 0.08);
  const teeth = new BlockBatch();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    // Medio milímetro detrás del frente del hueco, que los tapa donde se tocan.
    teeth.boxC(0.1, 0.16, 0.02, HUB, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.075, 0, 0, a + Math.PI / 2);
  }
  g.add(teeth.build({ castShadow: false, receiveShadow: false }));
  return g;
}

/** Las mismas luces que la vitrina de la tienda: cielo, sol y un relleno frío. */
function lights(): THREE.Object3D[] {
  const hemi = new THREE.HemisphereLight(0xd6ecff, 0x86a96e, 1.8);
  const sun = new THREE.DirectionalLight(0xfff3dd, 2.4);
  sun.position.set(4, 8, 6);
  const fill = new THREE.DirectionalLight(0xbfd8ff, 0.6);
  fill.position.set(-5, 2, 4);
  return [hemi, sun, fill];
}

/** Cámara sin perspectiva (como una maqueta) ajustada a lo que ocupa el casete en pantalla. */
function frame(root: THREE.Object3D): THREE.OrthographicCamera {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.copy(center).addScaledVector(VIEW, 30);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
  const lo = new THREE.Vector2(Infinity, Infinity);
  const hi = new THREE.Vector2(-Infinity, -Infinity);
  const corner = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
    lo.min(new THREE.Vector2(corner.x, corner.y));
    hi.max(new THREE.Vector2(corner.x, corner.y));
  }
  const half = Math.max(hi.x - lo.x, hi.y - lo.y) / 2 / FILL;
  const mid = lo.add(hi).multiplyScalar(0.5);
  Object.assign(camera, { left: mid.x - half, right: mid.x + half, top: mid.y + half, bottom: mid.y - half });
  camera.updateProjectionMatrix();
  return camera;
}
