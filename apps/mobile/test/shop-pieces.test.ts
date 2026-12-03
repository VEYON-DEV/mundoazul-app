import { SHOP_IDS, type ShopItemId } from '@mundoazul/shared';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PreviewResources } from '../src/lib/previews/resources';
import { ciudad } from '../src/world/islands/ciudad';
import { FOLIAGE_MATERIAL, Kit, LIGHT_MATERIAL, windTime } from '../src/world/kit';
import { SHOP_PIECES } from '../src/world/shop-pieces';
import { shopPreview } from '../src/world/shop-preview';

function vertices(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const inst = mesh as THREE.InstancedMesh;
    if (mesh.isMesh) n += mesh.geometry.getAttribute('position').count * (inst.isInstancedMesh ? inst.count : 1);
  });
  return n;
}

function materialsOf(root: THREE.Object3D): THREE.Material[] {
  const all = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) for (const m of [mesh.material].flat()) all.add(m);
  });
  return [...all];
}

/** Lo que recibe el shader de un material al compilarse: sus uniformes y su texto. */
function compile(material: THREE.Material): THREE.WebGLProgramParametersWithUniforms {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader, fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

const isLight = (m: THREE.Material) => m.onBeforeCompile === LIGHT_MATERIAL.onBeforeCompile;
const isFoliage = (m: THREE.Material) => m.customProgramCacheKey() === FOLIAGE_MATERIAL.customProgramCacheKey();

function built(draw: (k: Kit) => void): { root: THREE.Group; kit: Kit } {
  const root = new THREE.Group();
  const kit = new Kit(root, 38, { seed: 5, color: '#F2B233', home: true });
  draw(kit);
  kit.finish();
  return { root, kit };
}

describe('lo que compras para tu casa', () => {
  it('aparece en tu jardín solo cuando lo tienes, cada cosa en su propio grupo', () => {
    const { root, kit } = built((k) => ciudad(k));
    const hidden = root.children.filter((c) => !c.visible);
    const shown = (owned: Iterable<ShopItemId>) => {
      for (const hook of kit.hooks) hook({ level: 0, owned: new Set(owned) });
      return hidden.filter((g) => g.visible);
    };
    const groups = new Set<THREE.Object3D>();
    for (const id of SHOP_IDS) {
      const visible = shown([id]);
      expect(visible, id).toHaveLength(1);
      groups.add(visible[0]!);
    }
    expect(groups.size).toBe(SHOP_IDS.length);
    expect(shown(SHOP_IDS)).toHaveLength(SHOP_IDS.length);
    expect(shown([])).toHaveLength(0);
  });

  it('la vitrina usa las mismas piezas que el jardín (las macetas: tres de las seis)', () => {
    for (const id of SHOP_IDS) {
      const yard = built((k) => SHOP_PIECES[id].yard(k, [-5.5, 3.4]));
      const showcase = built((k) => SHOP_PIECES[id].showcase(k));
      const ratio = id === 'macetas' ? 2 : 1;
      expect(vertices(yard.root), id).toBe(vertices(showcase.root) * ratio);
      expect(yard.kit.anims.length, id).toBe(showcase.kit.anims.length + (id === 'perro' ? 1 : 0));
    }
  });

  it('cada vista previa encuadra su pieza completa y se libera', () => {
    for (const id of SHOP_IDS) {
      const source = shopPreview(id);
      expect(source.key).toMatch(new RegExp(`^shop:${id}:v\\d+$`));
      const { scene, camera, dispose } = source.create();
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      expect(box.isEmpty(), id).toBe(false);
      for (let i = 0; i < 8; i++) {
        const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
        expect(Math.abs(p.x), id).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y), id).toBeLessThanOrEqual(1);
      }
      expect(() => dispose()).not.toThrow();
    }
  });

  it('la vitrina se ve siempre de día y sin viento, aunque el mundo vivo esté de noche', () => {
    // Como build-world deja sus materiales: de día brillo 0.22 y viento quieto; de noche 0.22 + 1.4 y el viento corriendo.
    const day = { glow: 0.22, wind: 0 };
    const world = { glow: LIGHT_MATERIAL.emissiveIntensity, wind: windTime.value };
    LIGHT_MATERIAL.emissiveIntensity = 1.62;
    windTime.value = 987.6;
    const worldDisposals = [vi.spyOn(LIGHT_MATERIAL, 'dispose'), vi.spyOn(FOLIAGE_MATERIAL, 'dispose')];
    const pool = new PreviewResources();
    try {
      const canonicalFoliage = compile(FOLIAGE_MATERIAL).vertexShader;
      let lights = 0;
      let crowns = 0;
      for (const id of SHOP_IDS) {
        const frame = shopPreview(id).create();
        const own = materialsOf(frame.scene);
        expect(own, id).not.toContain(LIGHT_MATERIAL);
        expect(own, id).not.toContain(FOLIAGE_MATERIAL);
        const ownDisposals = own.filter((m) => isLight(m) || isFoliage(m)).map((m) => vi.spyOn(m, 'dispose'));
        // Igual que el renderer de vistas previas: copias de la ráfaga, con sus ganchos de shader.
        const release = pool.isolate(frame.scene);
        for (const m of materialsOf(frame.scene)) {
          if (isLight(m)) {
            lights++;
            expect((m as THREE.MeshLambertMaterial).emissiveIntensity, id).toBe(day.glow);
          } else if (isFoliage(m)) {
            crowns++;
            const shader = compile(m);
            expect(shader.uniforms.uWind, id).not.toBe(windTime);
            expect(shader.uniforms.uWind!.value, id).toBe(day.wind);
            expect(shader.vertexShader, id).toBe(canonicalFoliage);
          }
        }
        release();
        frame.dispose();
        ownDisposals.forEach((dispose) => expect(dispose, id).toHaveBeenCalledTimes(1));
      }
      expect(lights).toBeGreaterThan(0);
      expect(crowns).toBeGreaterThan(0);
      expect(LIGHT_MATERIAL.emissiveIntensity).toBe(1.62);
      expect(windTime.value).toBe(987.6);
      worldDisposals.forEach((dispose) => expect(dispose).not.toHaveBeenCalled());
    } finally {
      pool.dispose();
      vi.restoreAllMocks();
      LIGHT_MATERIAL.emissiveIntensity = world.glow;
      windTime.value = world.wind;
    }
  });
});
