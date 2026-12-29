/**
 * The cumulus deck: a slab of cloud CLOUD_THICK_KM high instead of a painted sheet. The pattern (atmosphere.ts
 * W_CLOUD) is baked once into a texture that the deck and every cloud shadow on the ground read. Each view ray walks
 * through the slab in a few steps, finds the cloud top below it and is lit there by the sun, so clouds have tops,
 * sides, flat undersides and shade each other. A drawing choice, not weather data.
 *
 * Weak graphics: fewer steps, then the flat sheet, picked by `CloudGovernor` from the frame rate; software
 * rendering starts with the flat sheet.
 */
import {
  HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MirroredRepeatWrapping, PlaneGeometry, Scene, ShaderMaterial,
  WebGLRenderTarget, type Camera, type WebGLRenderer,
} from 'three';
import { CLOUD_MAP_KM, W_ATMOS, W_CLOUD, W_CLOUD_PATTERN, W_NOISE } from './atmosphere';
import { FRAG_PRELUDE, VERT_END, VERT_PRELUDE } from './shared';

/** Height of the deck, base to the highest tops (km). */
export const CLOUD_THICK_KM = 0.9;
/** Cloud map size (px): 156 m per texel over CLOUD_MAP_KM. */
const MAP_PX = 1024;

/** 2: full steps; 1: half; 0: the flat sheet. */
export type CloudLevel = 0 | 1 | 2;
export const CLOUD_STEPS: Record<CloudLevel, number> = { 2: 20, 1: 9, 0: 0 };

export const cloudVert = /* glsl */ `
${VERT_PRELUDE}
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_END}
}`;

export const cloudFrag = /* glsl */ `
${FRAG_PRELUDE}
${W_NOISE}
${W_ATMOS}
${W_CLOUD}
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uCloudThick;
varying vec3 vWorld;
#if CLOUD_STEPS > 0
/** Height of the cloud top over p, 0..1 of the slab; 0 = clear sky. fine: km-scale puffs fade out with distance. */
float wCloudTop(vec2 p, float lod, float fine) {
  vec2 q = wCloudQ(p);
  float n = textureLod(uCloudMap, q / ${CLOUD_MAP_KM.toFixed(1)}, lod).r + CLOUD_LIFT;
  n += (textureLod(uCloudMap, q / 23.0 + 0.37, lod + 2.8).r - 0.5) * 0.27;
  if (fine > 0.0) n += (textureLod(uCloudMap, q / 5.1 + 0.11, lod + 5.0).r - 0.5) * 0.07 * fine;
  float t = clamp((n - wCloudThr()) / 0.34, 0.0, 1.0);
  return t * (1.9 - 0.9 * t);
}
void main() {
  vec3 ro = cameraPosition, toFace = vWorld - ro;
  float dFace = length(toFace);
  vec3 rd = toFace / dFace;
  float lo = uCloudAlt, hi = uCloudAlt + uCloudThick;
  // Seen from outside only the nearer face draws; from inside the slab both do.
  bool upper = vWorld.y > 0.5 * (lo + hi);
  if ((ro.y > hi && !upper) || (ro.y < lo && upper)) discard;
  float iy = 1.0 / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y);
  float ta = (lo - ro.y) * iy, tb = (hi - ro.y) * iy;
  float t0 = max(min(ta, tb), 0.0), t1 = min(max(ta, tb), t0 + 14.0);
  float fade = 1.0 - smoothstep(200.0, 290.0, t0);
  if (t1 <= t0 || fade <= 0.0) discard;
  // Mip level from the pixel's size across the ray; grazing rays get a little more.
  float px = max(t0, 1.0) * 0.0011;
  float lod = max(0.0, log2(px / ${(CLOUD_MAP_KM / MAP_PX).toFixed(5)}) + 0.35 * log2(1.0 / max(abs(rd.y), 0.03)));
  float fine = 1.0 - smoothstep(12.0, 40.0, t0);
  // Rays that only just miss a cloud still see its thin edge: how near they came decides how much.
  float soft = 0.05 + 0.13 * fine, span = t1 - t0, hit = -1.0, clear = t0, least = 9.0, nearest = t0, cover = 1.0;
  for (int i = 0; i < CLOUD_STEPS; i++) {
    // Short steps first: they are the ones close to the eye.
    float k = (float(i) + 0.5) / float(CLOUD_STEPS), t = t0 + span * k * (0.35 + 0.65 * k);
    vec3 p = ro + rd * t;
    float up = wCloudTop(p.xz, lod, fine), d = (p.y - lo) / uCloudThick - up;
    if (d < 0.0) { hit = t; break; }
    if (up > 0.02 && d < least) { least = d; nearest = t; }
    clear = t;
  }
  if (hit < 0.0) {
    float w = span / float(CLOUD_STEPS);
    for (int i = 0; i < 4; i++) {
      w *= 0.5;
      for (int k = -1; k <= 1; k += 2) { float t = clamp(nearest + float(k) * w, t0, t1); vec3 p = ro + rd * t; float up = wCloudTop(p.xz, lod, fine), d = (p.y - lo) / uCloudThick - up; if (up > 0.02 && d < least) { least = d; nearest = t; } }
    }
    if (least > soft) discard;
    cover = 1.0 - max(least, 0.0) / soft; cover *= cover; hit = clear = nearest;
  }
  for (int i = 0; i < 6; i++) {
    float m = 0.5 * (clear + hit);
    vec3 p = ro + rd * m;
    if ((p.y - lo) / uCloudThick < wCloudTop(p.xz, lod, fine)) hit = m; else clear = m;
  }
  vec3 pos = ro + rd * hit;
  float top = wCloudTop(pos.xz, lod, fine), h = clamp((pos.y - lo) / uCloudThick, 0.0, 1.0);
  float e = max(0.09, px);
  vec2 g = vec2(wCloudTop(pos.xz + vec2(e, 0.0), lod, fine) - wCloudTop(pos.xz - vec2(e, 0.0), lod, fine),
    wCloudTop(pos.xz + vec2(0.0, e), lod, fine) - wCloudTop(pos.xz - vec2(0.0, e), lod, fine)) * uCloudThick / (2.0 * e);
  vec3 nrm = normalize(vec3(-g.x, 1.0, -g.y));
  // Sunlight walking in through the neighbours.
  float shade = 0.0;
  for (int i = 1; i <= 3; i++) {
    vec3 s = pos + uSunDir * (0.2 * float(i));
    shade += clamp(wCloudTop(s.xz, lod, fine) - (s.y - lo) / uCloudThick, 0.0, 1.0);
  }
  bool under = rd.y > 0.0 && h < 0.04;
  float lit = clamp(dot(nrm, uSunDir) * 0.78 + 0.22, 0.0, 1.0) * exp(-shade * 1.3) * mix(0.5, 1.0, sqrt(h));
  // Undersides are in shade, thin edges let the light through.
  if (under) lit = mix(0.72, 0.14, smoothstep(0.03, 0.6, top));
  vec3 col = mix(uCloudDark, uCloudLit, clamp(lit * 1.3, 0.0, 1.0));
  float a = smoothstep(0.0, under ? 0.14 : 0.20, top) * cover * fade * smoothstep(0.15, 1.2, hit);
  if (a < 0.02) discard;
  col = atmoApply(col, cameraPosition, pos);
  gl_FragColor = vec4(col, a);
  // Depth of the cloud itself, not of the slab's face: a jet in front of the cloud stays in front.
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  gl_FragDepth = log2(1.0 + (vFragDepth - 1.0) * hit / dFace) * logDepthBufFC * 0.5;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
#else
void main() {
  if (vWorld.y > uCloudAlt + 0.5 * uCloudThick) discard;
  vec2 p = vWorld.xz;
  float dist = length(cameraPosition - vWorld);
  float fade = smoothstep(0.4, 2.0, dist) * (1.0 - smoothstep(200.0, 290.0, dist));
  vec2 q = wCloudQ(p);
  float cb = wCloudBase(q);
  // Clear sky: the puff detail adds at most 0.2, so skip it early.
  if (fade <= 0.0 || cb + 0.2 < wCloudThr()) discard;
  float n = cb + wFbm3(q * 0.55 + 7.0) * 0.2;
  // Crisper cauliflower edges on the near clouds.
  float cNear = 1.0 - smoothstep(20.0, 45.0, dist);
  if (cNear > 0.0) n += ((wNoise(q * 2.4 + 3.0) - 0.5) * 0.06 + (wNoise(q * 6.5 + 1.0) - 0.5) * 0.035) * cNear;
  float th = wCloudThr();
  float a = smoothstep(th, th + mix(0.06, 0.035, cNear), n) * fade;
  if (a < 0.02) discard;
  // Sun side of each puff brighter, lee side in the blue-grey shade; thick cores read white from above.
  float ns = wCloudField(p + normalize(uSunDir.xz + 1e-4) * 0.7);
  float lit = clamp(0.58 + (n - ns) * 8.0, 0.0, 1.0);
  float thick = smoothstep(th, th + 0.2, n);
  vec3 top = mix(uCloudDark, uCloudLit, clamp(lit * 0.75 + thick * 0.4, 0.0, 1.0));
  vec3 under = mix(uCloudDark, uCloudLit * 0.7, (1.0 - thick) * 0.6 + lit * 0.15);
  vec3 col = cameraPosition.y > vWorld.y ? top : under;
  col = atmoApply(col, cameraPosition, vWorld);
  gl_FragColor = vec4(col, a * 0.94);
  #include <logdepthbuf_fragment>
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
#endif`;

/** Bake the cloud pattern into a texture (one draw, at start and after a restored context). */
export function bakeCloudMap(renderer: WebGLRenderer, camera: Camera): WebGLRenderTarget {
  const rt = new WebGLRenderTarget(MAP_PX, MAP_PX, {
    type: HalfFloatType, wrapS: MirroredRepeatWrapping, wrapT: MirroredRepeatWrapping, generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false,
  });
  rt.texture.name = 'cloud pattern';
  const material = new ShaderMaterial({
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${W_NOISE}\n${W_CLOUD_PATTERN}\nvarying vec2 vUv;\nvoid main() { gl_FragColor = vec4(wCloudPattern(vUv * ${CLOUD_MAP_KM.toFixed(1)}), 0.0, 0.0, 1.0); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const prev = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(prev);
    quad.geometry.dispose();
    material.dispose();
  }
  return rt;
}

/** Software renderers (no graphics card) start with the flat sheet. */
export function startCloudLevel(rendererName: string): CloudLevel {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererName) ? 0 : 2;
}

/**
 * Steps the clouds down when the picture stays slow, never back up (no flipping between looks). Feed it the seconds
 * between frames; it answers with the level to use. One slow second (a page still loading, a hitch) changes nothing.
 */
export class CloudGovernor {
  private sum = 0;
  private n = 0;
  private slow = 0;
  /** Seconds left before it starts to judge (loading, shader builds; also after each step down). */
  private wait = 3;
  constructor(public level: CloudLevel) {}

  frame(dt: number): CloudLevel {
    if (this.level === 0 || dt <= 0) return this.level;
    // A gap (hidden tab, breakpoint): start again.
    if (dt >= 0.1) { this.sum = this.n = 0; return this.level; }
    if (this.wait > 0) { this.wait -= dt; return this.level; }
    this.sum += dt; this.n++;
    if (this.sum < 1) return this.level;
    this.slow = this.n < SLOW_FPS ? this.slow + 1 : 0;
    this.sum = this.n = 0;
    if (this.slow >= SLOW_SECONDS) { this.level = (this.level - 1) as CloudLevel; this.slow = 0; this.wait = 1; }
    return this.level;
  }
}
/** Below this many frames a second, for this many seconds in a row, the clouds get simpler. */
const SLOW_FPS = 40;
const SLOW_SECONDS = 3;
