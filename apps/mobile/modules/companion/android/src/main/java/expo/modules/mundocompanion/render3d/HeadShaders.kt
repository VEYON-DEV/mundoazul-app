package expo.modules.mundocompanion.render3d

/*
 * El material de los bloques de three (MeshLambertMaterial con color por
 * vértice) bajo las luces del retrato, como lo compila three r186: Lambert
 * (difuso / π) con hemisferio y tres luces direccionales, tono ACES Filmic y
 * salida sRGB (OutputPass). GLSL ES 3.00: el mismo texto corre en WebGL2, y el
 * banco web lo compara pixel a pixel con three (.dev-logs/companion3d-2026-10-29).
 * Partes copiadas de three.js (licencia MIT): RRTAndODTFit, ACESFilmicToneMapping
 * y las curvas sRGB.
 */
object HeadShaders {
  const val VERTEX = """#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor;
uniform mat4 uModel;
uniform mat4 uViewProjection;
out vec3 vNormal;
out vec3 vColor;

vec3 sRGBToLinear(vec3 c) {
  return mix(pow(c * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045))));
}

void main() {
  vNormal = mat3(uModel) * aNormal;
  vColor = sRGBToLinear(aColor.rgb);
  gl_Position = uViewProjection * uModel * vec4(aPosition, 1.0);
}
"""

  const val FRAGMENT = """#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uLightDir[3];
uniform vec3 uLightColor[3];
uniform float uExposure;
out vec4 fragColor;

const float RECIPROCAL_PI = 0.3183098861837907;

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 ACESFilmicToneMapping(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602)
  );
  color *= uExposure / 0.6;
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}

vec3 sRGBTransferOETF(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 irradiance = mix(uGround, uSky, 0.5 * n.y + 0.5);
  for (int i = 0; i < 3; i++) irradiance += clamp(dot(n, uLightDir[i]), 0.0, 1.0) * uLightColor[i];
  vec3 radiance = irradiance * vColor * RECIPROCAL_PI;
  fragColor = vec4(sRGBTransferOETF(ACESFilmicToneMapping(radiance)), 1.0);
}
"""
}
