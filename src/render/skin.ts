/** Painted exteriors: sRGB colour, linear contact shade/roughness/metal and optional relief in metres. */
import {
  ClampToEdgeWrapping, Color, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial,
  NoColorSpace, RedFormat, SRGBColorSpace, Texture, Vector2,
} from 'three';
import { DAYLIGHT } from './daylight';
import type { GraphicsLevel } from './graphics';

export interface SkinInfo { heightM: [number, number]; textureM: number }
export interface SkinMaps { color: Texture; height: Texture | null; orm: Texture; info: SkinInfo; dispose(): void }
export interface SkinUrls { color: string; height?: string; orm: string }

/** A picture straight from the file: no colour conversion, no premultiplied alpha. */
export async function loadPicture(url: string, o: { srgb?: boolean; grey?: boolean; anisotropy?: number; flip?: boolean } = {}): Promise<Texture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const image = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: o.flip ? 'flipY' : 'none' });
  const t = new Texture(image as unknown as HTMLImageElement);
  t.flipY = false; t.colorSpace = o.srgb ? SRGBColorSpace : NoColorSpace; t.wrapS = t.wrapT = ClampToEdgeWrapping;
  if (o.grey) t.format = RedFormat;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = o.anisotropy ?? 4; t.needsUpdate = true;
  t.addEventListener('dispose', () => image.close());
  return t;
}

export async function loadSkinMaps(urls: SkinUrls, info: SkinInfo, level: GraphicsLevel): Promise<SkinMaps> {
  const a = level === 'high' ? 8 : 2;
  const results = await Promise.allSettled([
    loadPicture(urls.color, { srgb: true, anisotropy: a }), level === 'high' && urls.height ? loadPicture(urls.height, { grey: true, anisotropy: a }) : null, loadPicture(urls.orm, { anisotropy: a }),
  ]);
  const failure = results.find(r => r.status === 'rejected');
  if (failure) {
    for (const r of results) if (r.status === 'fulfilled') r.value?.dispose();
    throw failure.reason;
  }
  const [color, height, orm] = results.map(r => r.status === 'fulfilled' ? r.value : null);
  if (!color || !orm) throw new Error('Missing exterior paint');
  return { color, height: height ?? null, orm, info, dispose() { color.dispose(); height?.dispose(); orm.dispose(); } };
}

// Use the same sky as the world, even for a preview without a reflection map. Directions in
// three's lighting chunks are in view space. A studio key light doubles as the sun.
const REFLECTION = DAYLIGHT + /* glsl */ `
uniform float uBurn;
vec3 skinSky(vec3 r, float blur) {
  vec3 d = inverseTransformDirection(r, viewMatrix);
  #if NUM_DIR_LIGHTS > 0
    vec3 s = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
  #else
    vec3 s = vec3(0., 1., 0.);
  #endif
  vec3 sky = daySky(d, s, max(0., cameraPosition.y * 1000.));
  return mix(vec3(.24, .216, .165), mix(min(sky, vec3(3.)), dayAmbient, blur),
    smoothstep(-.04 - blur, .04 + blur, d.y));
}
`;

// Normalized mesh-local positions keep the soot pattern fixed through motion and replay.
const CHAR = /* glsl */ `
varying vec3 vSkinPoint;
float skinHash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float skinAsh(vec3 p) {
  vec3 i = floor(p), f = smoothstep(0., 1., fract(p));
  vec3 e = vec3(0., 1., 0.);
  vec2 a = mix(vec2(skinHash(i), skinHash(i + e.xxy)),
               vec2(skinHash(i + e.yxx), skinHash(i + e.yxy)), f.x);
  vec2 b = mix(vec2(skinHash(i + e), skinHash(i + e.xyy)),
               vec2(skinHash(i + e.yyx), skinHash(i + e.yyy)), f.x);
  return mix(mix(a.x,b.x,f.y), mix(a.y,b.y,f.y), f.z);
}`;

const RELIEF = /* glsl */ `
#ifdef SKIN_RELIEF
{
  vec2 e = uReliefPx; float l = texture2D(uRelief, vMapUv - vec2(e.x, 0.0)).r, r = texture2D(uRelief, vMapUv + vec2(e.x, 0.0)).r, d = texture2D(uRelief, vMapUv - vec2(0.0, e.y)).r, u = texture2D(uRelief, vMapUv + vec2(0.0, e.y)).r;
  vec3 m = normalize(vec3((l - r) * uReliefK, (d - u) * uReliefK, 1.0)), q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
  vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float k = max(dot(T, T), dot(B, B)); k = k > 0.0 ? inversesqrt(k) : 0.0;
  normal = normalize(T * k * m.x + B * k * m.y + normal * m.z);
}
#endif
`;

export interface PaintedMaterial extends MeshStandardMaterial { userData: { burn: { value: number } } & Record<string, unknown> }

// Low and offline colour: a square base with a strip of 3x marking tiles below.
// The lossless alpha in the top left is a page table, never opacity. See paint.py:small_color.
const MARKINGS = /* glsl */ `
  vec2 atlas = vec2(textureSize(map, 0));
  vec2 pixel = vMapUv * atlas.x;
  vec2 dx = dFdx(pixel), dy = dFdy(pixel);
  float footprint = max(dot(dx, dx), dot(dy, dy));
  vec3 paint = texture2D(map, pixel / atlas).rgb;
  if (footprint < 4.) {
    vec2 block = floor(clamp(pixel, vec2(0.), vec2(atlas.x - .001)) / 8.);
    float page = round(texelFetch(map, ivec2(block), 0).a * 255.);
    if (page > 0. && page < 255.) {
      float cols = floor(atlas.x / 32.);
      vec2 tile = vec2(mod(page - 1., cols), floor((page - 1.) / cols));
      vec2 at = vec2(0., atlas.x + 8.) + 32. * tile + 4. + 3. * (pixel - block * 8.);
      // Use the original continuous gradients across page boundaries, with a slight
      // bias towards the finer mip to keep thin strokes dark at normal viewing distance.
      vec3 detail = textureGrad(map, at / atlas, 2.3 * dx / atlas, 2.3 * dy / atlas).rgb;
      paint = mix(detail, paint, smoothstep(.8, 4., footprint));
    }
  }
  diffuseColor.rgb *= paint;
`;

/** Keep three's lights, shadow, fog, instancing and emissive channel (also used by the pod renderer).
 * A single ORM fetch feeds the three surface properties. Burn is shared only within this instance. */
export function paintedMaterial(maps: SkinMaps, burn: { value: number }, inside = false): PaintedMaterial {
  const m = new MeshStandardMaterial({ map: maps.color, metalness: 1, roughness: 1 }) as PaintedMaterial;
  m.name = inside ? 'nozzle inside' : 'painted skin';
  m.userData.burn = burn;
  if (inside) { m.emissive = new Color(1, .29, .055); m.emissiveIntensity = 0; }
  const relief = maps.height, size = relief ? (relief.image as { width: number }).width : 1;
  const color = maps.color.image as { width: number; height: number };
  const tiled = color.height > color.width;
  const span = maps.info.heightM[1] - maps.info.heightM[0];
  if (relief) m.defines = { ...m.defines, SKIN_RELIEF: '' };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      uBurn: burn, uSurface: { value: maps.orm }, uRelief: { value: relief },
      uReliefPx: { value: new Vector2(1 / size, 1 / size) }, uReliefK: { value: span * size / (2 * maps.info.textureM) },
    });
    sh.vertexShader = 'varying vec3 vSkinPoint;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinPoint = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
        ${REFLECTION}
        ${CHAR}
        uniform sampler2D uSurface, uRelief;
        uniform vec2 uReliefPx;
        uniform float uReliefK;`)
      .replace('#include <map_fragment>', `${tiled ? MARKINGS : '#include <map_fragment>'}
        vec3 surface = texture2D(uSurface, vMapUv).rgb;
        float contact = surface.r * surface.r;
        // Ash catches on high spots; recesses and streaks of grease blacken first.
        float soot = 0.;
        if (uBurn > 0.) {
          float patches = .63 * skinAsh(vSkinPoint * 6.) + .37 * skinAsh(vSkinPoint * 26.);
          float ash = smoothstep(.49, .82, patches + .14 * (surface.g - .5) + diffuseColor.g * .19);
          soot = smoothstep(patches * .56, .46 + patches * .54, uBurn);
          vec3 cinder = mix(vec3(.007, .006, .005), vec3(.125, .111, .096), ash * contact);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .055 + cinder, soot);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(surface.g, .91, soot);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surface.b * (1. - soot);')
      .replace('#include <normal_fragment_maps>', RELIEF)
      .replace('#include <opaque_fragment>', `
        vec3 v = normalize(vViewPosition);
        vec3 sky = skinSky(reflect(-v, normal), roughnessFactor);
        vec3 f = mix(vec3(.032), diffuseColor.rgb, metalnessFactor);
        vec3 fresnel = mix(f, vec3(1.), pow(1. - saturate(dot(normal, v)), 5.));
        float sheen = 1. - .66 * roughnessFactor;
        vec3 indirect = reflectedLight.indirectDiffuse + sky * fresnel * sheen * sheen;
        outgoingLight = contact * indirect + reflectedLight.directDiffuse + reflectedLight.directSpecular
          + totalEmissiveRadiance * (1. - soot);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `exterior:${relief ? 'relief' : tiled ? 'tiled' : 'flat'}`;
  return m;
}

/** One transparent pass. At grazing angles the sky takes over from the warm tint and visible cockpit. */
export function glassMaterial(burn: { value: number }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ name: 'canopy glass', roughness: .12, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    sh.uniforms.uBurn = burn;
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
${REFLECTION}`)
      .replace('#include <opaque_fragment>', `
        vec3 v = normalize(vViewPosition);
        float rim = pow(1. - saturate(dot(normal, v)), 2.);
        vec3 reflected = skinSky(reflect(-v, normal), .065);
        vec3 glass = mix(vec3(.068, .038, .013), reflected * vec3(.91, .74, .52), .24 + .74 * rim);
        outgoingLight = mix(glass + min(totalSpecular, vec3(5.)) * .52, vec3(.012), uBurn);
        diffuseColor.a = mix(.48 + .51 * rim, 1., uBurn);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'exterior:glass';
  return m;
}
