import type { ShopItemId } from '@mundoazul/shared';
import * as THREE from 'three';
import type { PreviewSource } from '../lib/previews/types';
import { disposeObject } from './blocks';
import { type AnimEnv, blockGroup, FOLIAGE_MATERIAL, Kit, LIGHT_MATERIAL, VIEW } from './kit';
import { SHOP_PIECES } from './shop-pieces';
import { keyWorldShaders } from './world-shader-keys';

/*
 * Vista previa en 3D de lo que vende la tienda: la misma pieza que aparece en
 * tu jardín, sobre un pedacito de isla (pasto y tierra, como las del mundo),
 * con las luces del mundo y vista desde el mismo ángulo que la ciudad.
 */

/** Sube la versión si cambia cómo se ve la vitrina: las imágenes guardadas se rehacen. */
const VERSION = 3;
const GRASS = '#7CCB5B';
const EARTH = ['#9B6B43', '#B98552'] as const;
const STILL: AnimEnv = { night: 0, active: true, camLocal: new THREE.Vector3() };
/** Brillo de las luces del mundo de día (build-world: 0.22 + noche × 1.4). */
const DAY_GLOW = 0.22;
/** Las copas en la pose del viento al empezar el mundo. */
const STILL_WIND = 0;
/** Cuánto del cuadro ocupa la pieza (deja aire para que no toque los bordes). */
const FILL = 0.84;

export function shopPreview(id: ShopItemId): PreviewSource {
  return {
    key: `shop:${id}:v${VERSION}`,
    exposure: 1,
    create() {
      // Las copias de daylit usan las claves de programa de las luces y copas del mundo: que ya estén puestas aunque el mundo no se haya armado.
      keyWorldShaders();
      const root = new THREE.Group();
      const k = new Kit(root, 4, { seed: 29, color: '#F2B233', home: true });
      SHOP_PIECES[id].showcase(k);
      k.finish();
      // Una vuelta de sus animaciones: los chorros de la fuente y la cola del gato toman su pose.
      for (const step of k.anims) step(0, 0.35, STILL);
      root.updateMatrixWorld(true);
      const piece = new THREE.Box3().setFromObject(root);
      root.add(plot(piece));
      const own = daylit(root);

      const scene = new THREE.Scene();
      scene.add(root, ...lights());
      return {
        scene,
        camera: frame(root),
        dispose: () => {
          disposeObject(root);
          for (const m of own) m.dispose();
        },
      };
    },
  };
}

/**
 * El mundo vivo cambia con la hora el brillo de sus luces y mece las copas con
 * el tiempo, en materiales que comparten todas las islas. La vitrina usa copias
 * propias con el mismo shader, fijas de día y sin viento, y nunca toca las del
 * mundo (que puede estar dibujándose a la vez).
 */
function daylit(root: THREE.Object3D): THREE.Material[] {
  const light = LIGHT_MATERIAL.clone();
  light.onBeforeCompile = LIGHT_MATERIAL.onBeforeCompile;
  light.customProgramCacheKey = () => LIGHT_MATERIAL.customProgramCacheKey();
  light.emissiveIntensity = DAY_GLOW;
  const foliage = FOLIAGE_MATERIAL.clone();
  const wind = { value: STILL_WIND };
  foliage.onBeforeCompile = (shader, renderer) => {
    FOLIAGE_MATERIAL.onBeforeCompile(shader, renderer);
    shader.uniforms.uWind = wind;
  };
  // El mismo texto de shader que las copas del mundo; solo el uniforme que lee es propio.
  foliage.customProgramCacheKey = () => FOLIAGE_MATERIAL.customProgramCacheKey();
  const own = new Map<THREE.Material, THREE.Material>([
    [LIGHT_MATERIAL, light],
    [FOLIAGE_MATERIAL, foliage],
  ]);
  const swap = (m: THREE.Material) => own.get(m) ?? m;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return [light, foliage];
}

/** Pedacito de isla bajo la pieza: pasto encima y dos capas de tierra. */
function plot(piece: THREE.Box3): THREE.Group {
  const size = piece.getSize(new THREE.Vector3());
  // Un borde de pasto proporcional: a un gatito le basta poco; al biohuerto, más.
  const pad = 0.25 + 0.25 * Math.max(size.x, size.z);
  const w = size.x + pad;
  const d = size.z + pad;
  const x = (piece.min.x + piece.max.x) / 2;
  const z = (piece.min.z + piece.max.z) / 2;
  return blockGroup((b) => {
    b.box(w, 0.16, d, GRASS, x, -0.16, z);
    b.box(w - 0.08, 0.22, d - 0.08, EARTH[1], x, -0.38, z);
    b.box(w - 0.3, 0.2, d - 0.3, EARTH[0], x, -0.58, z);
  });
}

/** Las mismas luces del mundo (cielo, sol y relleno frío), sin sombras. */
function lights(): THREE.Object3D[] {
  const hemi = new THREE.HemisphereLight(0xd6ecff, 0x86a96e, 1.8);
  const sun = new THREE.DirectionalLight(0xfff3dd, 2.7);
  sun.position.set(4, 8, 5);
  const fill = new THREE.DirectionalLight(0xbfd8ff, 0.55);
  fill.position.set(-5, 3, -4);
  return [hemi, sun, fill];
}

/**
 * Cámara en la dirección de la de la ciudad, sin perspectiva (como una maqueta
 * sobre la mesa), ajustada a lo que ocupa la pieza en pantalla.
 */
function frame(root: THREE.Object3D): THREE.OrthographicCamera {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 100);
  camera.position.copy(center).addScaledVector(VIEW, 30);
  camera.lookAt(center);
  camera.updateMatrixWorld(true);
  // Lo que ocupa la caja de la pieza vista desde la cámara.
  const lo = new THREE.Vector2(Infinity, Infinity);
  const hi = new THREE.Vector2(-Infinity, -Infinity);
  const corner = new THREE.Vector3();
  const onScreen = new THREE.Vector2();
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
    onScreen.set(corner.x, corner.y);
    lo.min(onScreen);
    hi.max(onScreen);
  }
  const half = Math.max(hi.x - lo.x, hi.y - lo.y) / 2 / FILL;
  const mid = lo.add(hi).multiplyScalar(0.5);
  camera.left = mid.x - half;
  camera.right = mid.x + half;
  camera.top = mid.y + half;
  camera.bottom = mid.y - half;
  camera.updateProjectionMatrix();
  return camera;
}
