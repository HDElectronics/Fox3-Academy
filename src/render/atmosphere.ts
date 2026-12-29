/**
 * Shared world shading: one atmosphere (sky gradient, sun glow, altitude-aware aerial perspective), one cloud
 * deck and one procedural land/sea surface, used by the Environment (sky dome, far ground, clouds) and by the
 * attack terrain, so the sky, the haze, the distant ground and the terrain mesh always agree at the horizon.
 *
 * Everything here is a drawing choice for a clean tactical trainer, not geography or weather data. GLSL is plain
 * WebGL2 (it must compile under SwiftShader); identifiers carry a `w` / `atmo` prefix so they never collide with
 * three.js chunks. Scene units are kilometres (1 unit = 1 km).
 */
import { Color, DataTexture, LinearFilter, RedFormat, RepeatWrapping, ShaderChunk, Vector2, Vector3, Vector4, type MeshLambertMaterial, type MeshStandardMaterial, type Texture } from 'three';
import { DAYLIGHT } from './daylight';
import type { Palette } from './palette';

type U<T> = { value: T };

/** Uniform objects shared by every world shader of one Stage (same objects, so runtime changes propagate). */
export interface AtmosphereUniforms {
  [name: string]: U<unknown>;
  uSunDir: U<Vector3>;
  uSunGlow: U<Color>;
  uZenith: U<Color>;
  uSkyMid: U<Color>;
  uHorizon: U<Color>;
  uAirHaze: U<Color>;
  /** Sea-level visibility scale (km). */
  uHazeKm: U<number>;
  /** Cloud deck altitude (km), coverage 0..1 (0 = none) and how much its shadow darkens the ground. */
  uCloudAlt: U<number>;
  uCloudCover: U<number>;
  uCloudShadow: U<number>;
  uClock: U<number>;
  /** Baked cloud pattern (clouds.ts bakeCloudMap); null without an Environment (then uCloudCover is 0). */
  uCloudMap: U<Texture | null>;
  uVolume: U<Texture | null>;
  /** Lattice values of the noise, one texel each (noiseTexture): fields, woods and cirrus read it instead of computing it. */
  uNoise: U<Texture>;
  /** Six metres of close ground seen from above (assets/ground), and how much of it to use: 0 until loaded. */
  uValley: U<Texture | null>; uFields: U<number>;
  uFarm: U<Texture | null>;
  uSoilMap: U<Texture | null>; uSoilOn: U<number>;
  /** Scene units per metre: 0.001, except in a scene built larger (the HARM vehicle gallery). */
  uMetre: U<number>;
  uTerrainHalf: U<Vector2>;
  /** 0: sea with a coastline (BVR); 1: land with lakes (airfields, SAM ranges). */
  uLandMode: U<number>;
  uFieldA: U<Color>; uFieldB: U<Color>; uFieldC: U<Color>; uFieldD: U<Color>;
  uForest: U<Color>; uScrub: U<Color>; uSoil: U<Color>; uRock: U<Color>; uSand: U<Color>;
  uSeaDeep: U<Color>; uSeaShallow: U<Color>;
}

export function createAtmosphereUniforms(p: Palette, sunDir: Vector3, clock: U<number>, hazeKm = 130): AtmosphereUniforms {
  const c = (x: Color) => ({ value: x.clone() });
  return {
    uSunDir: { value: sunDir },
    uSunGlow: { value: p.sunlight.clone().multiplyScalar(1.0) },
    uZenith: c(p.zenith), uSkyMid: c(p.skyMid), uHorizon: c(p.horizon), uAirHaze: c(p.airHaze),
    uHazeKm: { value: hazeKm },
    uCloudAlt: { value: 2.2 }, uCloudCover: { value: 0 }, uCloudShadow: { value: 0.42 },
    uClock: clock, uVolume: { value: null }, uCloudMap: { value: null }, uNoise: { value: noiseTexture() }, uValley: { value: null }, uFields: { value: 0 }, uSoilMap: { value: null }, uSoilOn: { value: 0 }, uMetre: { value: 0.001 }, uTerrainHalf: { value: new Vector2() },
    uLandMode: { value: 0 }, uFarm: { value: null },
    uFieldA: c(p.fieldA), uFieldB: c(p.fieldB), uFieldC: c(p.fieldC), uFieldD: c(p.fieldD),
    uForest: c(p.forest), uScrub: c(p.scrub), uSoil: c(p.soil), uRock: c(p.rock), uSand: c(p.sand),
    uSeaDeep: c(p.seaDeep), uSeaShallow: c(p.seaShallow),
  };
}

/** Lattice size of the noise texture: the pattern repeats after this many cells. */
const NOISE_PX = 256;
let noise: DataTexture | null = null;
/** The noise's own hash at 256 x 256 whole points, so near the origin the pattern is the computed one. Shared, never disposed. */
export function noiseTexture(): DataTexture {
  if (noise) return noise;
  // Single precision, step by step, as a graphics card computes wHash.
  const f = Math.fround, fract = (x: number) => f(x - Math.floor(x)), d = new Uint8Array(NOISE_PX * NOISE_PX);
  for (let y = 0; y < NOISE_PX; y++) for (let x = 0; x < NOISE_PX; x++) {
    let a = fract(f((x > 127 ? x - 256 : x) * f(0.1031))), b = fract(f((y > 127 ? y - 256 : y) * f(0.1031))), c = a;
    const o = f(33.33), k = f(f(f(a * f(b + o)) + f(b * f(c + o))) + f(c * f(a + o)));
    a = f(a + k); b = f(b + k); c = f(c + k);
    d[y * NOISE_PX + x] = Math.round(fract(f(f(a + b) * c)) * 255);
  }
  noise = new DataTexture(d, NOISE_PX, NOISE_PX, RedFormat);
  noise.wrapS = noise.wrapT = RepeatWrapping; noise.minFilter = noise.magFilter = LinearFilter; noise.needsUpdate = true;
  return noise;
}

/** The same noise read from the texture: one fetch instead of four hashes, for shaders that need many octaves. */
export const W_NOISE_FAST = /* glsl */ `
uniform sampler2D uNoise;
float tNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(uNoise, (i + f + 0.5) / ${NOISE_PX}.0, 0.0).r; }
const mat2 T_ROT = mat2(0.8, 0.6, -0.6, 0.8);
float tFbm3(vec2 p) { float s = 0.5 * tNoise(p); p = T_ROT * p * 2.03 + 17.1; s += 0.25 * tNoise(p); p = T_ROT * p * 2.01 + 9.2; s += 0.125 * tNoise(p); return s / 0.875; }
float tFbm5(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * tNoise(p); p = T_ROT * p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s / 0.96875; }`;
/** Let a piece of GLSL read its noise from the texture. */
export const fastNoise = (glsl: string): string => glsl.replace(/\bw(Noise|Fbm3|Fbm5)\(/g, 't$1(');

/** Hash, value noise and fBm (all 0..1). */
export const W_NOISE = /* glsl */ `
float wHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const mat2 W_ROT = mat2(0.8, 0.6, -0.6, 0.8);
float wFbm3(vec2 p) {
  float s = 0.5 * wNoise(p); p = W_ROT * p * 2.03 + 17.1;
  s += 0.25 * wNoise(p); p = W_ROT * p * 2.01 + 9.2;
  s += 0.125 * wNoise(p);
  return s / 0.875;
}
float wFbm5(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * wNoise(p); p = W_ROT * p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s / 0.96875;
}`;

/** Air density thins above flying height so terrain still reads in the tactical overview. */
export const W_ATMOS = /* glsl */ `
${DAYLIGHT}
uniform vec3 uSunDir, uSkyMid;
uniform float uHazeKm, uMetre;
vec3 atmoSky(vec3 d) { return daySky(d, uSunDir, cameraPosition.y / uMetre); }
vec3 atmoApply(vec3 col, vec3 cam, vec3 p) {
  vec3 ray = p - cam;
  float dist = max(length(ray), 1e-6);
  float altitude = max(cam.y, p.y) * .001 / uMetre;
  float air = dist * .001 / uMetre / (1.0 + .098 * max(0.0, altitude - 7.0));
  float haze = 1.0 - exp(-air * .026 * (130.0 / uHazeKm));
  vec3 veil = mix(vec3(.205, .344, .53), dayHorizon(dot(ray / dist, uSunDir)), haze * haze * haze);
  return mix(col, veil, haze);
}`;

/** Three broad weather banks and eight narrower ones across a repeating square. */
export const CLOUD_MAP_KM = 57.6;
export const W_CLOUD_PATTERN = /* glsl */ `
uniform highp sampler3D uVolume;
float wCloudPattern(vec2 uv) {
  return .74 * texture(uVolume, vec3(uv * 3., .27)).r + .26 * texture(uVolume, vec3(uv * 8., .46)).r;
}`;

/** The same bank supplies the visible billows and the moving shade below them. */
export const W_CLOUD = /* glsl */ `
uniform float uCloudAlt, uCloudCover, uCloudShadow, uClock;
uniform sampler2D uCloudMap;
vec2 wCloudQ(vec2 p) { return p + vec2(.004, .0016) * uClock; }
float wCloudBase(vec2 q) { return texture2D(uCloudMap, q / ${CLOUD_MAP_KM}).r; }
float wLift() { return (uCloudCover - .3) * .46; }
float wCloudShade(vec3 pos) {
  if (uCloudCover <= 0.) return 1.;
  vec3 km = pos * (.001 / uMetre);
  float t = (uCloudAlt + .45 - km.y) / max(.08, uSunDir.y);
  if (t <= 0.) return 1.;
  float n = wCloudBase(wCloudQ(km.xz + uSunDir.xz * t)) + wLift();
  return 1. - uCloudShadow * smoothstep(.46, .64, n);
}`;

/** Procedural land and sea albedo (p in km, px = pixel footprint in km for anti-aliasing). */
export const W_LAND = /* glsl */ `
uniform float uLandMode;
uniform vec3 uFieldA;
uniform vec3 uFieldB;
uniform vec3 uFieldC;
uniform vec3 uFieldD;
uniform vec3 uForest;
uniform vec3 uScrub;
uniform vec3 uSoil;
uniform vec3 uRock;
uniform vec3 uSand;
uniform vec3 uSeaDeep;
uniform vec3 uSeaShallow;
/** Signed coast value: > 0 land, < 0 water. */
float wCoast(vec2 p) {
  if (uLandMode > 0.5) {
    float lake = wFbm3(p * 0.09 + vec2(31.0, 4.0));
    return 0.66 - lake + 0.5 * exp(-dot(p, p) / 100.0);
  }
  float n = wFbm5(p * 0.0105 + vec2(3.7, 1.3)) - 0.5;
  n += (wFbm3(p * 0.075 + 11.0) - 0.5) * 0.2;
  n += dot(p, vec2(0.0011, -0.0009));
  n -= 0.22 * exp(-dot(p, p) / 1600.0);
  if (abs(n - .03) < .012) n += .012 * (tFbm3(p * 1.3) - .5) * (1. - smoothstep(.004, .012, abs(n - .03)));
  return n - 0.03;
}
/** Long dark bands offshore, a lighter shelf, broken surf and short, wind-driven facets near the ship. */
vec3 wOcean(vec2 p, float c, float px, out vec2 slope) {
  float shelf = 1. - smoothstep(.001, .038, -c);
  vec2 wind = mat2(.92, .39, -.39, .92) * p;
  float gust = tNoise(wind * vec2(.6, 1.8)) * .65 + tNoise(wind * vec2(3., 11.)) * .35;
  vec3 deep = uSeaDeep * (.71 + .53 * gust);
  vec3 water = mix(deep, uSeaShallow * (.74 + .5 * gust), shelf);
  slope = vec2(0.);
  #ifdef W_CLOSE
  if (px < .06) {
    vec2 a = wind * vec2(26., 63.) + uClock * vec2(.03, .18);
    vec2 b = wind * vec2(95., 213.) + uClock * vec2(-.27, .56);
    vec2 ripple = vec2(tNoise(a), tNoise(a + 47.)) - .5;
    ripple += (vec2(tNoise(b), tNoise(b - 17.)) - .5) * (1. - smoothstep(.001, .012, px));
    if (px < .003) {
      vec2 q = p * vec2(390., 870.) + uClock * vec2(.61, .87);
      ripple += (vec2(tNoise(q), tNoise(q + 38.)) - .5) * (1. - smoothstep(.00025, .003, px));
    }
    slope = ripple * (.08 + .09 * gust) * (1. - smoothstep(.007, .06, px));
    water *= 1. + .26 * ripple.y;
  }
  #else
  if (px < .015) {
    vec2 f = wind * vec2(47., 134.) + uClock * vec2(.16, .4);
    slope = (vec2(tNoise(f), tNoise(f + 13.)) - .5) * .12 * (1. - smoothstep(.003, .015, px));
    water *= 1. + 1.9 * slope.y;
  }
  #endif
  float surf = 1. - smoothstep(.00015, .00083, abs(c));
  return mix(water, vec3(.48, .63, .65), surf * (.35 + .65 * gust));
}
/** World-aligned mosaic on both sides of the terrain boundary. The long warp breaks up distant repeats. */
uniform sampler2D uValley, uFarm;
uniform float uFields;
vec3 wLand(vec2 p, float px, float slopeDeg, float hN, float openG) {
  // A quantised texture interpolation step in the valley warp can move a
  // furrow several metres. Keep the two long waves in full precision.
  vec2 wave = p * .041;
  vec2 offset = (uLandMode > .5 ? vec2(wWarp(wave), wWarp(wave + 31.)) : vec2(tNoise(wave), tNoise(wave + 31.))) - .5;
  vec2 uv = mat2(.86, .51, -.51, .86) * (p + 3.2 * offset) / 20.4 + vec2(.44, .46);
  vec3 field = texture2D(uValley, uv).rgb;
  vec3 crop = mix(uFieldB, field * field, uFields) * (1. + offset.x * .24);
  float thicket = smoothstep(4., 18., slopeDeg + 3. * hN + offset.y * 8.);
  float pad = openG * (1. - smoothstep(.18, .55, field.r));
  crop = mix(crop, uForest, thicket * .72);
  crop = mix(crop, mix(uFieldC, uFieldB, .48), pad * .84);
  if (uLandMode > .5 && px < .022) {
    // The metre-scale mosaic follows the same warp as the long fields. Use a
    // continuous coordinate (no fract), so even the tile boundaries filter.
    vec2 farm = uv * (20.4 / 1.024);
    vec4 detail = texture(uFarm, farm);
    float close = 1. - smoothstep(.003, .022, px);
    // Bright specks representing distant hamlets turn into featureless white
    // patches at field height. Let the detailed crops take over there.
    crop = mix(crop, min(crop, uFieldC), close * .92);
    float forest = max(thicket, (1. - smoothstep(.18, .33, field.r)) * (1. - openG));
    vec3 tint = vec3(1.,.42,-.55) * (detail.g - .48);
    vec3 grain = mix(vec3(1.55 * (detail.r - .5)) + tint * .74, vec3((detail.b - .5) * 1.85), forest);
    grain += (detail.b - .5) * .57;
    #ifdef W_CLOSE
    vec4 clump = texture(uFarm, p * 6.1);
    grain += vec3((clump.a - .5) * 1.08 + (clump.b - .5) * .52);
    #endif
    crop *= max(vec3(.22), 1. + grain * close);
  }
  return crop;
}`;

/** Grid lines (spacing in km), anti-aliased, fading out where they would crowd. */
export const W_GRID = /* glsl */ `
uniform vec3 uGridColor;
uniform float uGridKm;
uniform float uGridAlpha;
float wGridLine(vec2 p, float spacing) {
  vec2 q = p / spacing;
  vec2 fw = max(fwidth(q), vec2(1e-5));
  vec2 g = abs(fract(q - 0.5) - 0.5) / fw;
  float l = 1.0 - min(min(g.x, g.y), 1.0);
  return l * clamp(1.0 - max(fw.x, fw.y) * 3.0, 0.0, 1.0);
}`;

/** Three scales of chipped earth. Match the relief to both the camera footprint and the world metre. */
const W_SOIL = /* glsl */ `
if (uSoilOn > .5) {
  float wClose = 1. - smoothstep(.04, .78, wPx / uMetre);
  if (wClose > .001) {
    vec2 wM = wP / uMetre;
    vec2 uv = mat2(.82, .57, -.57, .82) * wM;
    uv += .43 * vec2(tNoise(uv * .12), tNoise(uv * .12 + .61));
    vec3 a = texture2D(uSoilMap, uv * .172).rgb;
    vec3 b = texture2D(uSoilMap, uv * .039).rgb;
    float patches = tFbm3(uv * .036);
    float grass = smoothstep(.48, .69, patches * .7 + b.r * .45 + a.r * .24 - .16);
    vec3 loam = mix(vec3(.27, .177, .094), vec3(.107, .108, .037), grass);
    vec2 slope = (a.gb - .5) * 1.85 + (b.gb - .5) * .76;
    #ifdef W_CLOSE
    vec3 grit = texture2D(uSoilMap, uv * 1.17).rgb;
    slope += grit.gb - .5;
    a.r += .55 * (grit.r - .53);
    #endif
    float dust = max(.2, a.r * 1.26 + .52 * b.r + .46 * (patches - .5));
    wAlb = mix(wAlb, mix(wAlb, loam, .72) * dust * dust, wClose);
    wBump -= slope.yx * wClose;
  }
}`;

export interface SurfacePatch {
  /** 'ground': the Environment's far ground (sea or land, grid). 'terrain': the attack height-field mesh. */
  kind: 'ground' | 'terrain';
  atmosphere: AtmosphereUniforms;
  /** Ground: the km grid uniforms. */
  grid?: { uGridColor: U<Color>; uGridKm: U<number>; uGridAlpha: U<number> };
  /** Terrain: fine albedo and normal detail for pod zoom. Default true. */
  detail?: boolean;
  /** Terrain: cleared pads (x, z, inner, outer radius in km); up to 8. */
  pads?: U<Vector4[]>;
  /** Terrain: relief (m) for height-based tinting. */
  reliefM?: number;
}

export const MAX_PADS = 8;
/** World position of the vertex (km), instance transform included (props are InstancedMeshes). */
const WORLD_POS = /* glsl */ `{
  vec4 wLocal = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wLocal = instanceMatrix * wLocal;
  #endif
  vWorldPos = (modelMatrix * wLocal).xyz;
}`;

/**
 * Patch a MeshStandardMaterial into a world surface: procedural albedo, water roughness and ripples, fine normal
 * detail, cloud shadows, the km grid (ground) and the shared aerial perspective. Lighting stays three.js
 * (sun, hemisphere, environment map), so the far ground and the terrain mesh are lit exactly alike.
 */
export function patchSurface(material: MeshStandardMaterial | MeshLambertMaterial, o: SurfacePatch): void {
  const terrain = o.kind === 'terrain';
  const detail = o.detail !== false;
  material.defines = { ...material.defines, [terrain ? 'W_TERRAIN' : 'W_GROUND']: '', ...(detail ? { W_DETAIL: '' } : {}), ...((material as MeshStandardMaterial).isMeshStandardMaterial ? { W_CLOSE: '' } : {}) };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, o.atmosphere);
    if (o.grid) Object.assign(shader.uniforms, o.grid);
    if (terrain) {
      shader.uniforms.uPads = o.pads ?? { value: Array.from({ length: MAX_PADS }, () => new Vector4(0, 0, -1, -1)) };
      shader.uniforms.uRelief = { value: Math.max(1, o.reliefM ?? 600) };
    }
    shader.vertexShader = /* glsl */ `
varying vec3 vWorldPos;
#ifdef W_TERRAIN
varying vec3 vTerrainN;
varying float vTerrainH;
#endif
#ifdef W_GROUND
uniform float uMetre;
${W_NOISE_FAST}
#endif
` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
#ifdef W_GROUND
// The enlarged vehicle gallery has no terrain tiles. Keep its site level, with low hills beyond.
if (uMetre > .002) {
  vec2 metres = (modelMatrix * vec4(transformed, 1.)).xz / uMetre;
  transformed.y = uMetre * smoothstep(140., 2600., length(metres)) * (35. + 380. * tFbm3(metres * .00068));
}
#endif
${WORLD_POS}
#ifdef W_TERRAIN
vTerrainN = normal;
vTerrainH = position.y;
#endif`);
    shader.fragmentShader = /* glsl */ `
varying vec3 vWorldPos;
#ifdef W_TERRAIN
varying vec3 vTerrainN;
varying float vTerrainH;
uniform vec4 uPads[${MAX_PADS}];
uniform float uRelief;
#endif
${W_NOISE}
${W_ATMOS}
${W_CLOUD}
${W_NOISE_FAST}
// Keep the coordinate warp out of fastNoise's substitution on Low as well.
float wWarp(vec2 p) { return wNoise(p); }
uniform sampler2D uSoilMap; uniform float uSoilOn;
${(material as MeshStandardMaterial).isMeshStandardMaterial ? W_LAND : fastNoise(W_LAND)}
#ifdef W_GROUND
${W_GRID}
uniform vec2 uTerrainHalf;
#endif
/** Gradient of value noise at frequency f (per km), for normal detail. */
vec2 wNoiseGrad(vec2 p, float f) {
  float e = 0.35;
  vec2 q = p * f;
  float n0 = tNoise(q);
  return vec2(tNoise(q + vec2(e, 0.0)) - n0, tNoise(q + vec2(0.0, e)) - n0) / e;
}
` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
vec2 wP = vWorldPos.xz;
// Pixel footprint (km): between the two screen axes, so grazing views low over the ground keep their detail.
float wPx = max(mix(sqrt(length(dFdx(wP)) * length(dFdy(wP))), length(fwidth(wP)), 0.3), 1e-6);
float wWater = 0.0;
vec2 wBump = vec2(0.0);
#ifdef W_GROUND
{
  // Solid, skirted height tiles completely cover this portion of the disc.
  if (all(lessThan(abs(wP), uTerrainHalf))) discard;
  float wC = wCoast(wP * (.001 / uMetre));
  float wCw = max(fwidth(wC), 1e-6);
  wWater = 1.0 - smoothstep(-wCw, wCw, wC);
  vec3 wAlb = uSand;
  if (wWater < 0.999) {
    // Land world: keep open farmland around the origin (the airfield) instead of woods.
    wAlb = wLand(wP * (.001 / uMetre), wPx * (.001 / uMetre), 0., 0., uLandMode * exp(-dot(wP, wP) / 3.));
    wAlb = mix(wAlb, uSand, (1.0 - smoothstep(0.0, 0.002 + 1.5 * wCw, wC)) * 0.6);
    if (wWater < 0.001) { ${W_SOIL} }
  }
  vec2 waves = vec2(0.);
  vec3 water = vec3(0.);
  if (wWater > .001) water = wOcean(wP, wC, wPx, waves);
  diffuseColor.rgb = mix(wAlb, water, wWater);
  wBump = mix(wBump, waves, wWater);
}
#endif
#ifdef W_TERRAIN
{
  vec3 wTN = normalize(vTerrainN);
  float wSlope = degrees(acos(clamp(wTN.y, 0.0, 1.0)));
  float wH = clamp(vTerrainH / uRelief, 0.0, 1.0);
  float wPad = 0.0, wJit = 0.92 + 0.16 * tNoise(wP * 3.0);
  for (int i = 0; i < ${MAX_PADS}; i++) {
    vec4 d = uPads[i];
    if (d.w > 0.0) wPad = max(wPad, 1.0 - smoothstep(d.z, d.w, length(wP - d.xy) * wJit));
  }
  vec3 wAlb = wLand(wP, wPx, wSlope * (1.0 - wPad), wH, wPad);
  wAlb = mix(wAlb, uSoil * (0.86 + 0.28 * tNoise(wP * 32.0)), smoothstep(13.0, 22.0, wSlope) * 0.65);
  wAlb = mix(wAlb, uRock * (0.82 + 0.36 * tNoise(wP * 55.0)), smoothstep(22.0, 34.0, wSlope));
  #ifdef W_DETAIL
  float wNear = 1.0 - smoothstep(0.0015, 0.008, wPx);
  wAlb *= 1.0 + (tNoise(wP * 400.0) - 0.5) * 0.18 * wNear + (tNoise(wP * 55.0) - 0.5) * 0.2 * (1.0 - smoothstep(0.006, 0.03, wPx))
    + (tNoise(wP * 16.0) - 0.5) * 0.14 * (1.0 - smoothstep(0.02, 0.08, wPx));
  wBump = (wNoiseGrad(wP, 26.0) * 0.1 * (1.0 - smoothstep(0.01, 0.05, wPx)) + wNoiseGrad(wP, 140.0) * 0.02 * wNear);
  #endif
  ${W_SOIL}
  diffuseColor.rgb = wAlb;
}
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.24, wWater);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef W_TERRAIN
{
  // Hill shading: the field's own normal, its slope drawn 1.6x steeper so gentle relief reads from altitude.
  vec3 wN = normalize(vTerrainN);
  wN = normalize(vec3(wN.x * 1.6 - wBump.x, wN.y, wN.z * 1.6 - wBump.y));
  normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
}
#else
if (wBump.x != 0.0 || wBump.y != 0.0) normal = normalize(normal + (viewMatrix * vec4(-wBump.x, 0.0, -wBump.y, 0.0)).xyz);
#endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  float wShade = wCloudShade(vWorldPos);
  reflectedLight.directDiffuse *= wShade;
  reflectedLight.directSpecular *= wShade;
  // Models need light from all round in their shade; open land with as much of it would look milky.
  reflectedLight.indirectDiffuse *= 0.78; reflectedLight.indirectSpecular *= mix(1.0, 0.7, wWater);
}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
#ifndef STANDARD
// Replace the sky fill from the environment map on Lambert surfaces.
gl_FragColor.rgb += diffuseColor.rgb * dayAmbient * .31;
#endif
#ifdef W_GROUND
if (wWater > .001) {
  vec3 wV = normalize(vWorldPos - cameraPosition);
  vec3 wR = reflect(wV, normalize(vec3(-wBump.x, 1., -wBump.y)));
  #ifdef W_CLOSE
  vec3 wSky = min(atmoSky(wR), vec3(2.));
  #else
  vec3 wSky = mix(dayHorizon(dot(wR, uSunDir)), vec3(.1,.27,.54), min(1., 1.7 * sqrt(max(0., wR.y))));
  #endif
  float wFresnel = .045 + .78 * pow(1. - clamp(-wV.y, 0., 1.), 5.);
  float wGlint = max(0., dot(wR, uSunDir));
  float wLight = wCloudShade(vWorldPos);
  vec3 wSea = mix(diffuseColor.rgb * (.36 + .9 * wLight), wSky, wFresnel);
  wSea += dayDirect * (pow(wGlint, 65.) * .22 + pow(wGlint, 510.) * 3.8) * wLight;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, wSea, wWater);
}
gl_FragColor.rgb = mix(gl_FragColor.rgb, uGridColor, (wGridLine(wP, uGridKm) * 0.45 + wGridLine(wP, uGridKm * 5.0) * 0.55) * uGridAlpha);
#endif
gl_FragColor.rgb = atmoApply(gl_FragColor.rgb, cameraPosition, vWorldPos);`);
    // At a grazing angle the centre of a multisampled pixel can fall beyond the
    // horizon even though a corner covers land. Extrapolating log depth there
    // yields a false near occluder. Interpolate inside the covered area instead.
    if (!terrain && (material as MeshStandardMaterial).isMeshStandardMaterial) {
      const centroid = (src: string, chunk: 'logdepthbuf_pars_vertex' | 'logdepthbuf_pars_fragment') =>
        src.replace(`#include <${chunk}>`, ShaderChunk[chunk].replace('varying float vFragDepth;', 'centroid varying float vFragDepth;'));
      shader.vertexShader = centroid(shader.vertexShader, 'logdepthbuf_pars_vertex');
      shader.fragmentShader = centroid(shader.fragmentShader, 'logdepthbuf_pars_fragment');
    }
  };
  material.customProgramCacheKey = () => `world-surface-v4:${o.kind}:${detail ? 1 : 0}:${material.type}`;
}

/**
 * Give a plain lit material (runway, props, ship) the shared aerial perspective, so it fades into the haze exactly
 * like the ground around it. `key` must be unique per distinct material setup.
 */
export function patchHaze(material: MeshStandardMaterial, atmosphere: AtmosphereUniforms, key = 'haze'): void {
  // Airfield and deck paints already carry the stencil used for long projected shadows.
  // Also take the nearby sun map on the actual painted surface, including its markings.
  material.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
    if (material.stencilWrite) object.receiveShadow = true;
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, atmosphere);
    shader.vertexShader = 'varying vec3 vWorldPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n${WORLD_POS}`);
    shader.fragmentShader = `varying vec3 vWorldPos;\n${W_ATMOS}\n` + shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\ngl_FragColor.rgb = atmoApply(gl_FragColor.rgb, cameraPosition, vWorldPos);');
  };
  material.customProgramCacheKey = () => `world-haze-v1:${key}`;
}
