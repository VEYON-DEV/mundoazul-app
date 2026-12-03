import * as THREE from 'three';

/*
 * Las luces con que se ve tu personaje: en el estudio, en la casa, en los
 * ejercicios, en la tarjeta del asistente y en las miniaturas. Un solo lugar
 * para que la prenda o la cabeza de la miniatura tenga el mismo color que la
 * puesta. Sol cálido de costado con relleno frío suave: la cara tiene un lado
 * en luz y otro en sombra, y la piel nunca se quema (el ambiente es bajo).
 */
export const STAGE_LIGHTS = {
  exposure: 1,
  /** Cielo frío arriba, rebote tibio del piso abajo. */
  sky: { color: 0xe2eeff, ground: 0xc9a07a, intensity: 1.05 },
  /** El sol de la tarde, de arriba a la derecha y por delante. */
  key: { color: 0xffe1bd, intensity: 3.5, position: [2.4, 4.2, 3.2] },
  /** Relleno frío del otro lado, para que la sombra no quede negra. */
  fill: { color: 0xadc9ff, intensity: 0.85, position: [-3, 1.5, 2] },
  /** Contraluz tibio que separa el cabello y los hombros del fondo. */
  rim: { color: 0xfff0d6, intensity: 1.1, position: [-1.6, 3, -3.4] },
} as const;

/** Sombras reales del sol: tamaño del mapa y cuánto suavizar el borde. */
export const STAGE_SHADOW = { mapSize: 1024, radius: 3, bias: -0.0004, normalBias: 0.02 } as const;

/** Las mismas luces, como objetos sueltos para una escena armada a mano (sin sombras reales). */
export function stageLights(): THREE.Light[] {
  const { sky, key, fill, rim } = STAGE_LIGHTS;
  const directional = ({ color, intensity, position }: { color: number; intensity: number; position: readonly [number, number, number] }) => {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(...position);
    return light;
  };
  return [new THREE.HemisphereLight(sky.color, sky.ground, sky.intensity), directional(key), directional(fill), directional(rim)];
}
