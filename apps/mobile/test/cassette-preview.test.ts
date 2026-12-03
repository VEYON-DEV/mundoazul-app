import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TRACK_IDS } from '../src/lib/music/music-choice';
import { CASSETTE_LABEL, cassettePreview } from '../src/world/cassette-preview';

// El casete de la música es un modelo 3D de verdad (no un dibujo plano): una vista
// previa por canción, con la etiqueta de su color, que libera todo lo suyo al terminar.
describe('casete de la música', () => {
  it('cada canción tiene su imagen y su color de etiqueta', () => {
    const keys = TRACK_IDS.map((id) => cassettePreview(id).key);
    expect(new Set(keys).size).toBe(TRACK_IDS.length);
    expect(new Set(TRACK_IDS.map((id) => CASSETTE_LABEL[id])).size).toBe(TRACK_IDS.length);
  });

  it('es un objeto con volumen, de frente y de costado, que entra entero en el cuadro', () => {
    const frame = cassettePreview('wanderlust').create();
    const box = new THREE.Box3().setFromObject(frame.scene);
    const size = box.getSize(new THREE.Vector3());
    // Como un casete: ~10 × 6,3 cm y con grosor.
    expect(size.x / size.y).toBeGreaterThan(1.4);
    expect(size.z).toBeGreaterThan(1);
    const camera = frame.camera as THREE.OrthographicCamera;
    camera.updateMatrixWorld(true);
    // Mira de costado y desde arriba: se ve su grosor.
    const view = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    expect(Math.abs(view.x)).toBeGreaterThan(0.2);
    expect(view.y).toBeLessThan(-0.2);
    for (let i = 0; i < 8; i++) {
      const corner = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      expect(Math.max(Math.abs(corner.x), Math.abs(corner.y))).toBeLessThanOrEqual(1);
    }
    frame.dispose();
  });

  it('al terminar libera sus geometrías y materiales', () => {
    const frame = cassettePreview('carefree').create();
    let disposed = 0;
    frame.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.addEventListener('dispose', () => disposed++);
    });
    let meshes = 0;
    frame.scene.traverse((o) => (meshes += (o as THREE.Mesh).isMesh ? 1 : 0));
    frame.dispose();
    expect(meshes).toBeGreaterThan(5);
    expect(disposed).toBe(meshes);
  });
});
