import type { MeshLambertMaterial, MeshStandardMaterial } from 'three';
import { patchSurface, type SurfacePatch } from '../atmosphere';

/** World km on both the disc and height tiles, even in enlarged galleries.
 * The 3072 working pixels in districts.py span 64 metres each. A much
 * longer undulation keeps opposite sides of very wide maps distinct. */
const landscape = /* glsl */ `
uniform sampler2D uDistricts;
uniform float uRegions;
vec3 wLocalLand(vec2 p, float px, float slopeDeg, float hN, float openG);
vec3 wLand(vec2 p, float px, float slopeDeg, float hN, float openG) {
  float rangeKm = length(cameraPosition - vWorldPos) * (.001 / uMetre);
  #ifdef W_CLOSE
    float regional = smoothstep(1.1, 6.5, rangeKm);
  #else
    // A longer transition preserves the hedges for longer without a
    // separate grain pass. Low switches to just the baked map by 14 km.
    float regional = smoothstep(1.1, 14., rangeKm);
  #endif
  regional *= uRegions * (1. - openG);
  vec3 albedo = vec3(0.);
  if (regional > 0.) {
    vec2 bend = 4. * sin(p.yx * vec2(.042, .057));
    vec2 q = (p + bend) / 196.608 + vec2(.42, .76);
    // The footprint comes from the continuous world surface, before any
    // branching at the coast. Trilinear filtering integrates subpixel plots.
    vec3 district = textureLod(uDistricts, q, log2(px * (2304. / 196.608))).rgb;
    albedo = mix(district * district, uFieldB * .76, .32 * smoothstep(48., 190., rangeKm));
  }
  #ifdef W_CLOSE
    // Keep fine boundaries and crowns. Suppress the smaller mosaic's big
    // dark blocks where rivers and woods already supply shade.
    if (regional >= 1. && rangeKm >= 28.) return albedo;
    vec3 plots = wLocalLand(p, px, slopeDeg, hN, openG);
    float grain = clamp(plots.g * 4.2 - .65, -.34, .44);
    float local = (1. - smoothstep(7., 28., rangeKm)) * uFields;
    albedo *= 1. + local * grain * (.45 + .55 * smoothstep(.03, .19, albedo.r));
  #else
    if (regional >= 1.) return albedo;
    vec3 plots = wLocalLand(p, px, slopeDeg, hN, openG);
  #endif
  return mix(plots, albedo, regional);
}`;

// A lake on the flat disc must close before hitting a straight edge of the
// elevated mesh. Leave the sea and the airfield's own lake mask alone.
const lakes = /* glsl */ `
  if (uLandMode > .5 && uTerrainHalf.x > 0.) {
    float margin = length(max(abs(wP) - uTerrainHalf, vec2(0.)));
    wC += .4 * (1. - smoothstep(0., 5., margin));
  }`;

/** Extend both world materials at the shared land entry point. */
export function patchLandscape(material: MeshStandardMaterial | MeshLambertMaterial, options: SurfacePatch): void {
  patchSurface(material, options);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('vec3 wLand(', landscape + '\nvec3 wLocalLand(')
      .replace('float wCw =', lakes + '\n  float wCw =')
      // The deck itself fades away at distance. Its repeating shadows used
      // to show through the land even in the widest tactical overview.
      .replace('float wShade = wCloudShade(vWorldPos);', `float wShade = wCloudShade(vWorldPos);
  if (wWater < 1.) wShade = mix(wShade, 1.,
    (1. - wWater) * smoothstep(22., 85., length(vWorldPos - cameraPosition) * (.001 / uMetre)));`);
  };
  material.customProgramCacheKey = () => 'landscape-v1:' + key;
}
