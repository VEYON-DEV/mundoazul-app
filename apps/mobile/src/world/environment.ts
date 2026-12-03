import * as THREE from 'three';
import { BlockBatch, seeded } from './blocks';
import { buildHorizon } from './world-horizon';
import { FOG_FAR, FOG_NEAR, type Palette } from './world-light';

/*
 * Lo que rodea a las islas: cielo con sol (y estrellas de noche), mar con olas
 * y aguas claras junto a las islas, cordillera a lo lejos, pájaros, un globo
 * aerostático y mariposas. Todo liviano: pocos polígonos y shaders simples.
 */

export interface EnvState {
  night: number;
  dusk: number;
  target: THREE.Vector3;
  camera: THREE.Vector3;
}

/* ---------- Cielo ---------- */

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uStars;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // Azul arriba y claro junto al horizonte; debajo, el mismo tono del mar lejano (sin costura).
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.35));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  // Bruma tibia del lado del sol, más fuerte cerca del horizonte.
  float haze = 1.0 - smoothstep(0.0, 0.45, abs(h));
  col += uSun * (pow(s, 900.0) * 3.0 + pow(s, 24.0) * 0.3 + pow(s, 3.0) * 0.16 * haze);
  if (uStars > 0.01 && h > 0.05) {
    vec3 cell = floor(d * 180.0);
    float star = step(0.9965, hash(cell));
    col += vec3(star) * uStars * (0.6 + 0.4 * hash(cell + 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ---------- Mar ---------- */

const SEA_VERT = `
uniform float uTime;
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  w.y += sin(w.x * 0.12 + uTime * 0.9) * 0.08 + cos(w.z * 0.15 + uTime * 0.7) * 0.06;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SEA_FRAG = `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform vec3 uCam;
uniform vec3 uFog;
uniform vec3 uSky;
uniform float uFogNear;
uniform float uFogFar;
uniform vec4 uIslands[10];
varying vec3 vWorld;
void main() {
  // Aguas claras y espuma alrededor de cada isla.
  float shore = 0.0;
  for (int i = 0; i < 10; i++) {
    vec4 isl = uIslands[i];
    if (isl.w <= 0.0) continue;
    vec2 q = abs(vWorld.xz - isl.xz) - vec2(isl.w);
    float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    shore = max(shore, 1.0 - smoothstep(0.0, 6.0, dist));
  }
  float waves = sin(vWorld.x * 0.35 + uTime * 1.3) * sin(vWorld.z * 0.31 - uTime * 1.1);
  vec3 col = mix(uDeep, uShallow, shore * 0.7);
  col += waves * 0.025;
  float foamLine = smoothstep(0.9, 0.99, shore) * (0.6 + 0.4 * sin(uTime * 2.0 + vWorld.x * 0.8));
  col = mix(col, uFoam, foamLine * 0.35);
  // Cerca se ve el agua clara; mirando lejos, el mar refleja el cielo del horizonte.
  vec3 view = normalize(uCam - vWorld);
  float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 3.0);
  col = mix(col, mix(uSky, uFog, fres), fres * 0.5);
  // Destellos del sol (o la luna): un reflejo nítido, un brillo amplio y chispas que titilan.
  vec3 refl = reflect(-normalize(uSunDir), vec3(0.0, 1.0, 0.0));
  float facing = max(dot(view, refl), 0.0);
  float glint = pow(facing, 120.0);
  float sheen = pow(facing, 8.0);
  float sparkle = step(0.86, fract(sin(dot(floor(vWorld.xz * 1.6), vec2(12.9898, 78.233)) + uTime * 0.6) * 43758.5453));
  col += uSun * (glint * 0.8 + sheen * 0.1 + sparkle * (glint * 1.4 + sheen * 0.3));
  float d = length(uCam - vWorld);
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Environment {
  group: THREE.Group;
  fog: THREE.Color;
  setIslands(list: { center: THREE.Vector3; half: number }[]): void;
  update(dt: number, t: number, s: EnvState, p: Palette): void;
}

const UP = new THREE.Vector3(0, 1, 0);
const tmpHead = new THREE.Vector3();
const tmpOff = new THREE.Vector3();
const M = new THREE.Matrix4();
const R = new THREE.Matrix4();
const W = new THREE.Matrix4();
/** Media vuelta: el ala izquierda es la derecha girada. */
const FLIP = new THREE.Matrix4().makeRotationY(Math.PI);
const C = (hex: string) => new THREE.Color(hex);
const DEEP_DAY = C('#1E7FC2');
const DEEP_NIGHT = C('#0E2E63');
const SHALLOW_DAY = C('#5FD3E0');
const SHALLOW_NIGHT = C('#2C6F9A');

export function buildEnvironment(viewDir: THREE.Vector3, along: THREE.Vector3, span: number): Environment {
  const group = new THREE.Group();
  const rand = seeded(23);
  const fog = new THREE.Color();

  /* Cielo: una cúpula que sigue a la cámara */
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSun: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uStars: { value: 0 },
    },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  group.add(sky);

  /* Mar con olas */
  const seaMat = new THREE.ShaderMaterial({
    vertexShader: SEA_VERT,
    fragmentShader: SEA_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: C('#1E7FC2') },
      uShallow: { value: C('#5FD3E0') },
      uFoam: { value: C('#F4FBFF') },
      uSun: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() },
      uCam: { value: new THREE.Vector3() },
      uFog: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
      uIslands: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    },
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 90, 90), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -3.15;
  sea.frustumCulled = false;
  group.add(sea);

  /*
   * Detrás de las islas, en capas que la bruma aclara: la otra orilla con sus
   * arboledas, las estribaciones verdes y la cordillera andina con nieve en las
   * cumbres (world-horizon.ts, con su propio azar). Aquí se gastan las tiradas
   * de las lomas y montañas de antes (4 por cada una de las 40 + 44): así
   * pájaros y mariposas salen donde siempre.
   */
  for (let i = 0; i < (40 + 44) * 4; i++) rand();
  const back = viewDir.clone().multiplyScalar(-1).setY(0).normalize();
  for (const part of buildHorizon(along, back, span)) group.add(part);

  /* Pájaros: dos bandadas en V que cruzan el cielo (cuerpos y alas instanciados: 2 dibujos en total) */
  const BIRDS = 5;
  const flocks: { birds: { off: THREE.Vector3; ph: number }[]; r: number; h: number; speed: number; a: number }[] = [];
  const birdMat = new THREE.MeshLambertMaterial({ color: '#2B3A55' });
  const birdBodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.14, 0.5), birdMat, BIRDS * 2);
  const birdWings = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.08, 0.18).translate(0.28, 0, 0), birdMat, BIRDS * 4);
  for (const m of [birdBodies, birdWings]) {
    m.frustumCulled = false;
    group.add(m);
  }
  for (let f = 0; f < 2; f++) {
    const birds = Array.from({ length: BIRDS }, (_, i) => {
      const row = Math.ceil(i / 2);
      const side = i === 0 ? 0 : i % 2 ? -1 : 1;
      return { off: new THREE.Vector3(side * row * 1.1, 0, -row * 1.2), ph: rand() * 6 };
    });
    flocks.push({ birds, r: 44 + f * 14, h: 22 + f * 5, speed: 0.05 + f * 0.02, a: f * 3 });
  }

  /* Globo aerostático que flota despacio */
  const balloon = new THREE.Group();
  const bb = new BlockBatch({ jitter: 0.03, seed: 5 });
  const stripes = ['#E8643C', '#F2B233', '#2E9E5B', '#3B6FD8'];
  for (let k = 0; k < 7; k++) {
    const r = [1.1, 1.6, 1.9, 2.0, 1.9, 1.5, 0.9][k]!;
    bb.box(r * 2, 0.6, r * 2, stripes[k % 4]!, 0, 2.6 + k * 0.6, 0);
  }
  bb.box(0.9, 0.6, 0.9, '#9A6A43', 0, 0, 0);
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]] as const) bb.box(0.05, 2.1, 0.05, '#6B4228', x, 0.6, z);
  balloon.add(bb.build({ receiveShadow: false }));
  group.add(balloon);

  /* Mariposas cerca de donde mira la cámara (todas las alas en una malla instanciada) */
  const FLIES = 8;
  const butterflies = Array.from({ length: FLIES }, () => ({
    base: new THREE.Vector3((rand() - 0.5) * 24, 0.8 + rand() * 1.2, (rand() - 0.5) * 24),
    ph: rand() * 10,
  }));
  const wings = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.22, 0.18).translate(0.11, 0, 0),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide }),
    FLIES * 2,
  );
  const wingColors = ['#F28AB0', '#FCD34D', '#FFFFFF', '#C38BE8', '#F59E0B'].map((c) => new THREE.Color(c));
  for (let i = 0; i < FLIES * 2; i++) wings.setColorAt(i, wingColors[Math.floor(i / 2) % wingColors.length]!);
  wings.frustumCulled = false;
  group.add(wings);

  const seaIslands = seaMat.uniforms.uIslands!.value as THREE.Vector4[];

  return {
    group,
    fog,
    setIslands(list) {
      list.slice(0, 10).forEach((isl, i) => seaIslands[i]!.set(isl.center.x, 0, isl.center.z, isl.half));
    },
    update(dt, t, s, p) {
      // Cielo y niebla con la paleta de la hora.
      skyMat.uniforms.uTop!.value.copy(p.top);
      skyMat.uniforms.uHorizon!.value.copy(p.horizon);
      skyMat.uniforms.uSun!.value.copy(p.sun).multiplyScalar(1 - s.night * 0.5);
      skyMat.uniforms.uSunDir!.value.copy(p.sunDir);
      skyMat.uniforms.uStars!.value = s.night;
      sky.position.copy(s.camera);
      fog.copy(p.horizon);

      seaMat.uniforms.uTime!.value = t;
      // Los destellos siguen la fuerza del sol: de noche son el brillo suave de la luna.
      seaMat.uniforms.uSun!.value.copy(p.sun).multiplyScalar(Math.min(1, p.sunIntensity / 3));
      seaMat.uniforms.uSunDir!.value.copy(p.sunDir);
      seaMat.uniforms.uCam!.value.copy(s.camera);
      seaMat.uniforms.uFog!.value.copy(p.horizon);
      seaMat.uniforms.uSky!.value.copy(p.top);
      (seaMat.uniforms.uDeep!.value as THREE.Color).copy(DEEP_DAY).lerp(DEEP_NIGHT, s.night * 0.8);
      (seaMat.uniforms.uShallow!.value as THREE.Color).copy(SHALLOW_DAY).lerp(SHALLOW_NIGHT, s.night * 0.7);
      sea.position.x = s.target.x;
      sea.position.z = s.target.z;

      let n = 0;
      for (const f of flocks) {
        f.a += dt * f.speed;
        tmpHead.set(Math.cos(f.a) * f.r, f.h + Math.sin(t * 0.3 + f.r) * 1.5, Math.sin(f.a) * f.r).add(s.target);
        const yaw = Math.atan2(-Math.sin(f.a), Math.cos(f.a));
        for (const b of f.birds) {
          tmpOff.copy(b.off).applyAxisAngle(UP, yaw).add(tmpHead);
          M.makeRotationY(yaw).setPosition(tmpOff);
          birdBodies.setMatrixAt(n, M);
          const flap = Math.sin(t * 9 + b.ph) * 0.6;
          birdWings.setMatrixAt(n * 2, W.multiplyMatrices(M, R.makeRotationZ(-flap)));
          birdWings.setMatrixAt(n * 2 + 1, W.multiplyMatrices(M, R.makeRotationZ(-flap).premultiply(FLIP)));
          n++;
        }
      }
      birdBodies.instanceMatrix.needsUpdate = true;
      birdWings.instanceMatrix.needsUpdate = true;
      birdBodies.visible = birdWings.visible = s.night < 0.7;

      const ba = t * 0.02;
      balloon.position.set(s.target.x + Math.cos(ba) * 34, 19 + Math.sin(t * 0.25) * 1.2, s.target.z - 26 + Math.sin(ba) * 12);
      balloon.rotation.y = t * 0.05;

      wings.visible = s.night < 0.5;
      if (wings.visible) {
        butterflies.forEach((b, i) => {
          b.ph += dt;
          const k = b.ph;
          tmpOff.set(s.target.x + b.base.x + Math.sin(k * 0.7) * 1.4, b.base.y + Math.sin(k * 2.1) * 0.25, s.target.z + b.base.z + Math.cos(k * 0.6) * 1.4);
          M.makeRotationY(k * 0.7).setPosition(tmpOff);
          const flap = Math.sin(k * 18) * 1.0;
          wings.setMatrixAt(i * 2, W.multiplyMatrices(M, R.makeRotationY(-flap)));
          wings.setMatrixAt(i * 2 + 1, W.multiplyMatrices(M, R.makeRotationY(flap + Math.PI)));
        });
        wings.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
