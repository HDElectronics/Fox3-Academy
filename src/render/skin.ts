/**
 * Painted surfaces of the exteriors (scripts/assets/kit/paint.py): one colour picture, one grey relief picture that the shader
 * turns into light and shade on joints and rivets, and one of contact shade, roughness and metal. Low loads the quarter-size
 * set without relief. Materials can char (`burn` 0..1) for wrecks. Glass is drawn in two layers: what is behind gets darker
 * and warmer, then sky and sun mirror on top.
 */
import {
  AddEquation, ClampToEdgeWrapping, Color, CustomBlending, FrontSide, LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace,
  OneFactor, RedFormat, SRGBColorSpace, SrcColorFactor, Texture, Vector2, ZeroFactor,
} from 'three';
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
  return t;
}

export async function loadSkinMaps(urls: SkinUrls, info: SkinInfo, level: GraphicsLevel): Promise<SkinMaps> {
  const a = level === 'high' ? 8 : 2;
  const [color, height, orm] = await Promise.all([
    loadPicture(urls.color, { srgb: true, anisotropy: a }), level === 'high' && urls.height ? loadPicture(urls.height, { grey: true, anisotropy: a }) : null, loadPicture(urls.orm, { anisotropy: a }),
  ]);
  return { color, height, orm, info, dispose() { color.dispose(); height?.dispose(); orm.dispose(); } };
}

const CHAR = /* glsl */ `
uniform float uBurn; varying vec3 vOwn;
float skinHash(vec3 p) { uvec3 q = uvec3(ivec3(p) + 4096) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; n ^= n >> 15; return float(n & 0xffffu) / 65535.0; }
float skinNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(skinHash(i), skinHash(i + vec3(1,0,0)), f.x), mix(skinHash(i + vec3(0,1,0)), skinHash(i + vec3(1,1,0)), f.x), f.y), mix(mix(skinHash(i + vec3(0,0,1)), skinHash(i + vec3(1,0,1)), f.x), mix(skinHash(i + vec3(0,1,1)), skinHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float skinFbm(vec3 p) { return skinNoise(p) * 0.48 + skinNoise(p * 2.1 + 5.0) * 0.27 + skinNoise(p * 4.7 + 1.0) * 0.16 + skinNoise(p * 10.3 + 3.0) * 0.09; }
`;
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

/** A material of its own (so one jet can burn alone); pictures are shared. `inside`: the glowing inside of an exhaust. */
export function paintedMaterial(maps: SkinMaps, inside = false): PaintedMaterial {
  const burn = { value: 0 }, m = new MeshStandardMaterial({ map: maps.color, roughnessMap: maps.orm, metalnessMap: maps.orm, aoMap: maps.orm, roughness: 1, metalness: 1, side: FrontSide }) as PaintedMaterial;
  m.name = inside ? 'nozzle inside' : 'painted skin'; m.userData.burn = burn;
  if (inside) { m.emissive = new Color(1, .36, .10); m.emissiveIntensity = 0; }
  const relief = maps.height, size = relief ? (relief.image as { width: number }).width : 1, span = maps.info.heightM[1] - maps.info.heightM[0];
  if (relief) m.defines = { ...m.defines, SKIN_RELIEF: '' };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uBurn: burn, uRelief: { value: relief }, uReliefPx: { value: new Vector2(1 / size, 1 / size) }, uReliefK: { value: span / (2 * maps.info.textureM / size) } });
    sh.vertexShader = 'varying vec3 vOwn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
    sh.fragmentShader = `${relief ? 'uniform sampler2D uRelief; uniform vec2 uReliefPx; uniform float uReliefK;' : ''}${CHAR}` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float charred = 0.0; if (uBurn > 0.0) { float n = skinFbm(vOwn * 1.3); charred = smoothstep(0.75 - uBurn * 0.95, 1.05 - uBurn * 0.75, n);
          vec3 soot = mix(vec3(0.012, 0.011, 0.010), vec3(0.055, 0.030, 0.018), smoothstep(0.42, 0.70, skinFbm(vOwn * 2.3 + 4.0))); soot = mix(soot, vec3(0.12, 0.112, 0.105), smoothstep(0.50, 0.78, skinFbm(vOwn * 1.7 + 9.0)) * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, soot, charred); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, charred);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - charred;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`);
  };
  m.customProgramCacheKey = () => `skin-v1:${relief ? 1 : 0}`;
  return m;
}

/** [darkens what is behind, mirrors the sky]: draw the same glass once with each, in this order. */
export function glassMaterials(tint = new Color(.64, .60, .48)): [MeshBasicMaterial, MeshStandardMaterial] {
  const through = new MeshBasicMaterial({ name: 'canopy glass', color: tint, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor, toneMapped: false });
  const mirror = new MeshStandardMaterial({ name: 'canopy glass mirror', color: 0x000000, roughness: .035, metalness: 0, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, envMapIntensity: 2.2 });
  return [through, mirror];
}
