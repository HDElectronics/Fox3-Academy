import { CustomToneMapping, ShaderChunk } from 'three';

/**
 * The daylight every 3D view shares: sun and sky colours, the sky as a function of direction, and the step from light to
 * screen colours. The values are the approved look of the graphics study; change them here only, so that sky, land, clouds,
 * painted models and smoke keep belonging together. GLSL names start with `day`.
 *
 * Light values are what a white surface sends back. A three.js light needs them times PI (`BRDF_Lambert` divides by it).
 */
/** Direct sunlight and open-sky light, linear RGB. */
export const DAY_SUN = [1.42, 1.29, 1.10] as const;
export const DAY_SKY = [0.39, 0.50, 0.68] as const;

const v3 = (c: readonly number[]): string => `vec3(${c.map(n => n.toFixed(4)).join(', ')})`;

export const DAYLIGHT = /* glsl */ `
#ifndef FOX_DAYLIGHT
#define FOX_DAYLIGHT
const vec3 dayDirect = ${v3(DAY_SUN)};
const vec3 dayAmbient = ${v3(DAY_SKY)};
/** Haze colour at the horizon; mu: cosine of the angle to the sun. */
vec3 dayHorizon(float mu) { return vec3(0.83, 1.02, 1.22) + vec3(0.67, 0.53, 0.35) * pow(max(0.0, mu), 5.0); }
/** Clear sky in direction d (unit, y up) with the sun at s, seen from an altitude in metres. */
vec3 daySky(vec3 d, vec3 s, float altitudeM) {
  float mu = dot(d, s), h = sqrt(clamp(d.y, 0.0, 1.0));
  vec3 zenith = mix(vec3(0.065, 0.235, 0.56), vec3(0.021, 0.099, 0.275), clamp(altitudeM / 6500.0, 0.0, 1.5));
  vec3 c = mix(dayHorizon(mu), zenith, 1.0 - exp(-h * 3.1));
  return c + vec3(1.0, 0.9, 0.68) * (0.012 / (1.003 - mu) + 50.0 * smoothstep(0.999975, 0.999991, mu));
}
/** Light to screen colours (display encoded): a soft photographic shoulder, white only in the hottest highlights. */
vec3 dayGrade(vec3 c) {
  c = max(vec3(0.0), c * vec3(1.0, 0.992, 0.98));
  vec3 f = (c * (1.72 * c + 0.165)) / (c * (1.65 * c + 0.83) + 0.195);
  return pow(clamp(f, 0.0, 1.0), vec3(0.4545));
}
#endif
`;

/** Install three's custom operator only. Standard materials then share the same curve
 * as the HDR resolve. The following colorspace_fragment does the final sRGB encoding. */
export function daylightToneMapping(): typeof CustomToneMapping {
  const chunk = ShaderChunk.tonemapping_pars_fragment;
  if (!chunk.includes('FOX_DAYLIGHT')) {
    ShaderChunk.tonemapping_pars_fragment = chunk.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `${DAYLIGHT}
vec3 CustomToneMapping(vec3 color) {
  vec3 c = dayGrade(color * toneMappingExposure);
  return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
}`);
  }
  return CustomToneMapping;
}
