import * as THREE from 'three';
import { RIGHT, VIEW } from './kit';

/*
 * La luz del mundo, como en las ilustraciones aprobadas: un sol cálido de
 * costado (a la derecha de la cámara, un poco por delante) que da volumen a los
 * bloques y deja sombras largas, un cielo que rellena las sombras con su color
 * frío y un relleno suave desde el lado de la cámara para que caras y fachadas
 * siempre se lean. Por la tarde el sol baja y se dora; de noche la luna toma su
 * lugar y el relleno es la luz tibia de los faroles del pueblo.
 *
 * Presupuesto de celular: una sola sombra (1024), tres luces para todo el
 * mundo y ninguna por farol: los faroles y ventanas brillan con LIGHT_MATERIAL.
 */

export interface Palette {
  /** Cielo arriba y en el horizonte (el horizonte también tiñe la niebla). */
  top: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  sunIntensity: number;
  /** Hacia dónde está el sol (o la luna), desde el suelo. */
  sunDir: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  /** Relleno desde el lado de la cámara: frío de día, tibio (faroles) de noche. */
  fill: THREE.Color;
  fillIntensity: number;
  fillDir: THREE.Vector3;
  exposure: number;
  /** Brillo de faroles, ventanas y agua encendida (LIGHT_MATERIAL). */
  lamps: number;
}

/** Una hora del día: colores e intensidades; ángulos en grados (az: desde detrás de la cámara hacia su derecha). */
interface Moment {
  top: string;
  horizon: string;
  sun: string;
  sunI: number;
  sunAz: number;
  sunElev: number;
  sky: string;
  ground: string;
  skyI: number;
  fill: string;
  fillI: number;
  exposure: number;
  lamps: number;
}

const DAY: Moment = {
  top: '#2F84DC', horizon: '#D6E9F5', sun: '#FFE4BC', sunI: 3.8, sunAz: 112, sunElev: 34,
  sky: '#B3D2FA', ground: '#9C8A5E', skyI: 0.8, fill: '#D7E2F7', fillI: 0.55, exposure: 1.05, lamps: 0.3,
};
const DUSK: Moment = {
  top: '#4F6FC4', horizon: '#FFC79A', sun: '#FFAE66', sunI: 3.3, sunAz: 112, sunElev: 14,
  sky: '#CDC3E6', ground: '#8A7058', skyI: 0.9, fill: '#B4C2F0', fillI: 0.5, exposure: 1.1, lamps: 0.9,
};
const NIGHT: Moment = {
  top: '#13245A', horizon: '#3C5A9C', sun: '#AFC4FF', sunI: 1.25, sunAz: 40, sunElev: 52,
  sky: '#7088D2', ground: '#433F62', skyI: 1.55, fill: '#FFB47C', fillI: 0.75, exposure: 1.25, lamps: 1.7,
};

/** Niebla: casi nada sobre la isla que miras; la cordillera y el mar lejano se funden con el horizonte. */
export const FOG_NEAR = 25;
export const FOG_FAR = 380;

/** Relleno: desde atrás de la cámara, a su izquierda y algo bajo. */
const FILL_AZ = -18;
const FILL_ELEV = 22;

const C = (hex: string) => new THREE.Color(hex);
const KEYS = [DAY, DUSK, NIGHT].map((m) => ({ m, top: C(m.top), horizon: C(m.horizon), sun: C(m.sun), sky: C(m.sky), ground: C(m.ground), fill: C(m.fill) }));
const BACK = new THREE.Vector3(VIEW.x, 0, VIEW.z).normalize();

/** Dirección en el mundo a partir de ángulos respecto de la cámara del carrusel. */
function aroundView(out: THREE.Vector3, azDeg: number, elevDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azDeg);
  const el = THREE.MathUtils.degToRad(elevDeg);
  return out
    .copy(BACK)
    .multiplyScalar(Math.cos(az) * Math.cos(el))
    .addScaledVector(RIGHT, Math.sin(az) * Math.cos(el))
    .setY(Math.sin(el));
}

const PAL: Palette = {
  top: new THREE.Color(),
  horizon: new THREE.Color(),
  sun: new THREE.Color(),
  sunIntensity: 1,
  sunDir: new THREE.Vector3(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  hemiIntensity: 1,
  fill: new THREE.Color(),
  fillIntensity: 1,
  fillDir: aroundView(new THREE.Vector3(), FILL_AZ, FILL_ELEV),
  exposure: 1,
  lamps: 0,
};

/**
 * La luz según la hora: se mezcla día → tarde → noche.
 * Devuelve siempre el mismo objeto: se llama en cada cuadro y no crea basura.
 */
export function paletteFor(night: number, dusk: number): Palette {
  const d = dusk * (1 - night);
  const [day, eve, dark] = KEYS as [(typeof KEYS)[0], (typeof KEYS)[0], (typeof KEYS)[0]];
  const mix = (k: 'top' | 'horizon' | 'sun' | 'sky' | 'ground' | 'fill', out: THREE.Color) => out.copy(day[k]).lerp(eve[k], d).lerp(dark[k], night);
  const num = (k: keyof Moment) => THREE.MathUtils.lerp(THREE.MathUtils.lerp(day.m[k] as number, eve.m[k] as number, d), dark.m[k] as number, night);
  mix('top', PAL.top);
  mix('horizon', PAL.horizon);
  mix('sun', PAL.sun);
  mix('sky', PAL.hemiSky);
  mix('ground', PAL.hemiGround);
  mix('fill', PAL.fill);
  PAL.sunIntensity = num('sunI');
  PAL.hemiIntensity = num('skyI');
  PAL.fillIntensity = num('fillI');
  PAL.exposure = num('exposure');
  PAL.lamps = num('lamps');
  aroundView(PAL.sunDir, num('sunAz'), num('sunElev'));
  return PAL;
}

export interface WorldLights {
  /** Luces de la hora; el sol sigue al punto que mira la cámara y su sombra cubre `extent` a cada lado. */
  update(p: Palette, ground: THREE.Vector3, extent: number): void;
}

const lightRight = new THREE.Vector3();
const lightUp = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Corre `point` sobre el plano de la sombra hasta la grilla de sus píxeles (de `texel` metros). */
export function snapToTexels(point: THREE.Vector3, sunDir: THREE.Vector3, texel: number): THREE.Vector3 {
  lightRight.crossVectors(WORLD_UP, sunDir).normalize();
  lightUp.crossVectors(sunDir, lightRight).normalize();
  const r = point.dot(lightRight);
  const u = point.dot(lightUp);
  point.addScaledVector(lightRight, Math.round(r / texel) * texel - r);
  return point.addScaledVector(lightUp, Math.round(u / texel) * texel - u);
}

/** Sol (o luna) con sombra, cielo y relleno: las únicas luces del mundo. */
export function createWorldLights(root: THREE.Object3D): WorldLights {
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { near: 1, far: 150 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  const fill = new THREE.DirectionalLight();
  root.add(hemi, sun, sun.target, fill, fill.target);
  let shadowExt = 0;
  const snapped = new THREE.Vector3();

  return {
    update(p, ground, extent) {
      hemi.color.copy(p.hemiSky);
      hemi.groundColor.copy(p.hemiGround);
      hemi.intensity = p.hemiIntensity;
      sun.color.copy(p.sun);
      sun.intensity = p.sunIntensity;
      fill.color.copy(p.fill);
      fill.intensity = p.fillIntensity;
      if (extent !== shadowExt) {
        shadowExt = extent;
        Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent });
        sun.shadow.camera.updateProjectionMatrix();
      }
      // La sombra avanza de a un píxel de su mapa: si siguiera a la cámara de a poco, sus bordes temblarían.
      snapToTexels(snapped.copy(ground), p.sunDir, (2 * extent) / sun.shadow.mapSize.x);
      sun.position.copy(snapped).addScaledVector(p.sunDir, 70);
      sun.target.position.copy(snapped);
      sun.target.updateMatrixWorld();
      fill.position.copy(ground).addScaledVector(p.fillDir, 40);
      fill.target.position.copy(ground);
      fill.target.updateMatrixWorld();
    },
  };
}
