import * as THREE from 'three';

/**
 * Three installs renderer-owned dispose listeners on resources it renders.
 * A temporary renderer must never attach those listeners to the world's
 * long-lived resources. Private materials/textures live for one render burst
 * so shaders stay warm. Geometry copies live for one frame; its model bindings
 * are restored before the source performs its own normal cleanup.
 */
export class PreviewResources {
  private readonly materials = new Map<THREE.Material, THREE.Material>();
  private readonly textures = new Map<THREE.Texture, THREE.Texture>();

  private texture(original: THREE.Texture): THREE.Texture {
    let copy = this.textures.get(original);
    if (!copy) {
      copy = original.clone();
      this.textures.set(original, copy);
    }
    return copy;
  }

  private material(original: THREE.Material): THREE.Material {
    const cached = this.materials.get(original);
    if (cached) return cached;
    const copy = original.clone();
    this.materials.set(original, copy);
    // Material.clone() omits these hooks; foliage and emissive world pieces
    // need the exact canonical shader customization and cache key.
    copy.onBeforeCompile = original.onBeforeCompile;
    copy.customProgramCacheKey = original.customProgramCacheKey;
    for (const [key, value] of Object.entries(original)) {
      if (value instanceof THREE.Texture) Reflect.set(copy, key, this.texture(value));
    }
    return copy;
  }

  isolate(scene: THREE.Scene): () => void {
    const geometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
    const bindings: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[] = [];
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      for (const binding of bindings) {
        binding.mesh.geometry = binding.geometry;
        binding.mesh.material = binding.material;
      }
      for (const geometry of geometries.values()) geometry.dispose();
      bindings.length = 0;
      geometries.clear();
    };
    try {
      scene.traverseVisible((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        bindings.push({ mesh, geometry: mesh.geometry, material: mesh.material });
        let geometry = geometries.get(mesh.geometry);
        if (!geometry) {
          geometry = mesh.geometry.clone();
          geometries.set(mesh.geometry, geometry);
        }
        mesh.geometry = geometry;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map((value) => this.material(value)) : this.material(mesh.material);
      });
      return release;
    } catch (error) {
      release();
      throw error;
    }
  }

  dispose() {
    for (const value of this.materials.values()) value.dispose();
    for (const value of this.textures.values()) value.dispose();
    this.materials.clear();
    this.textures.clear();
  }
}
