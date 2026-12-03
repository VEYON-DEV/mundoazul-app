import { ISLANDS } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildIslandBackdrop, buildIslandScenery } from '../src/world/island-backdrop';

it('libera una sola vez los materiales propios del fondo y conserva los compartidos', () => {
  const backdrop = buildIslandBackdrop('digital');
  const materials = new Set<THREE.Material>();
  backdrop.root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  const checks = [...materials].map((material) => ({ shared: Boolean(material.userData.shared), dispose: vi.spyOn(material, 'dispose') }));
  let instances = 0;
  backdrop.root.traverse((object) => { if ((object as THREE.InstancedMesh).isInstancedMesh) instances++; });
  const instanceDisposal = vi.spyOn(THREE.InstancedMesh.prototype, 'dispose');
  expect(checks.some((check) => !check.shared)).toBe(true);
  expect(instances).toBeGreaterThan(0);
  try {
    backdrop.dispose();
    backdrop.dispose();
    for (const check of checks) expect(check.dispose).toHaveBeenCalledTimes(check.shared ? 0 : 1);
    expect(instanceDisposal).toHaveBeenCalledTimes(instances);
  } finally { checks.forEach((check) => check.dispose.mockRestore()); instanceDisposal.mockRestore(); }
});

// Misma cámara de cuerpo entero que AvatarPreview: mira al centro del personaje
// desde adelante y un poco arriba, y se aleja según el hueco que deja la interfaz
// (3,9 en una tarjeta; hasta 16 con letra grande y la pregunta flotando encima).
const CENTER = new THREE.Vector3(0, 0.74, 0);
const AXIS = new THREE.Vector3(0, 0.3, 3.9).normalize();
const DISTANCES = [3.9, 6, 10, 16];

/** Triángulos de la isla de fondo que podrían quedar delante del personaje. */
function frontTriangles(root: THREE.Object3D): THREE.Triangle[] {
  root.updateMatrixWorld(true);
  const out: THREE.Triangle[] = [];
  const m = new THREE.Matrix4();
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.getIndex();
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    const corner = (t: number, k: number) => index?.getX(t * 3 + k) ?? t * 3 + k;
    for (let n = 0; n < (inst?.count ?? 1); n++) {
      m.copy(mesh.matrixWorld);
      if (inst) inst.getMatrixAt(n, m).premultiply(mesh.matrixWorld);
      for (let t = 0; t < (index?.count ?? pos.count) / 3; t++) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, corner(t, k)).applyMatrix4(m)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
        // Lo que está detrás del personaje o es piso no lo tapa.
        if (Math.max(a.z, b.z, c.z) < 0.45 || Math.max(a.y, b.y, c.y) < 0.06) continue;
        out.push(new THREE.Triangle(a, b, c));
      }
    }
  });
  return out;
}

/** Puntos del personaje (de los pies a la cabeza) que algo de la isla tapa desde la cámara. */
function hiddenPoints(tris: THREE.Triangle[], distance: number): number {
  const camera = CENTER.clone().addScaledVector(AXIS, distance);
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  let hidden = 0;
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 16; j++) {
      const point = new THREE.Vector3(-0.4 + 0.1 * i, 0.05 + 0.1 * j, 0.25);
      ray.set(camera, point.clone().sub(camera).normalize());
      const far = camera.distanceTo(point);
      if (tris.some((t) => ray.intersectTriangle(t.a, t.b, t.c, false, hit) && hit.distanceTo(camera) < far)) hidden++;
    }
  }
  return hidden;
}

describe('isla de fondo detrás de tu personaje', () => {
  it('no deja nada delante de tu personaje en ninguna isla, ni con la cámara lejos', () => {
    for (const island of ISLANDS) {
      const scenery = buildIslandScenery(island.id);
      const tris = frontTriangles(scenery.root);
      for (const distance of DISTANCES) expect({ island: island.id, distance, hidden: hiddenPoints(tris, distance) }).toEqual({ island: island.id, distance, hidden: 0 });
      scenery.dispose();
    }
  });
});
