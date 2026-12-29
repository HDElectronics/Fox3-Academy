/** Sunlit cumulus in a shallow band. Integrate colour and opacity at reduced resolution;
 * composite against full-resolution scene depth, never against an earlier frame. */
import {
  HalfFloatType, LinearFilter, Mesh, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, WebGLRenderTarget,
  type Camera, type WebGLRenderer, type Texture,
} from 'three';
import { CLOUD_MAP_KM, W_ATMOS, W_CLOUD, W_CLOUD_PATTERN, type AtmosphereUniforms } from './atmosphere';

export const CLOUD_THICK_KM = 0.9;
export type CloudLevel = 0 | 1 | 2;
export const CLOUD_STEPS: Record<CloudLevel, number> = { 2: 40, 1: 20, 0: 0 };

export const cloudVert = /* glsl */ `
varying vec3 ray;
varying vec2 coord;
void main() {
  coord = uv;
  vec2 xy = (position.xy + projectionMatrix[2].xy) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  ray = vec3(xy, -1.) * mat3(viewMatrix);
  gl_Position = vec4(position.xy, 0., 1.);
}`;

export const cloudFrag = /* glsl */ `
${W_ATMOS}
${W_CLOUD}
varying vec3 ray;
varying vec2 coord;
uniform highp sampler3D uVolume;
uniform sampler2D uDeck;
uniform float logDepthBufFC;
uniform mat4 projectionMatrix;
float sat(float x) { return clamp(x, 0., 1.); }
float jitter(vec2 p) {
  vec3 q = fract(p.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float density(vec3 p, float detail) {
  float h = p.y * 2.25;
  vec3 q = p * vec3(.57, .74, .57);
  float c = wCloudBase(p.xz) + wLift() - .123 * h * h;
  if (c < .35) return 0.;
  c += .23 * (texture(uVolume, q * .49).g - .5) + .132 * (texture(uVolume, q * 1.31).r - .5);
  if (detail > 0.) c += detail * .055 * (texture(uVolume, q * 3.1).r - .5);
  return sat((c - .575) * 8.);
}
// The band is centred at local y=0. Shorten grazing rays, including when the eye is inside it.
vec4 cloud(vec3 eye, vec3 d, float start, float stop) {
#if CLOUD_STEPS > 0
  float detail = 1. - smoothstep(8., 26., start);
  float count = floor(float(CLOUD_STEPS) * mix(.32, 1., 1. - smoothstep(5., 36., start)));
  float stride = (stop - start) / count;
  float t = start + stride * (.09 + .82 * jitter(gl_FragCoord.xy));
  float phase = pow(max(0., dot(d, uSunDir)), 8.);
  vec4 result = vec4(0.);
  for (int i = 0; i < CLOUD_STEPS; i++) {
    if (float(i) >= count) break;
    vec3 p = eye + d * t;
    float den = density(p, detail);
    if (den > .002) {
      float a = 1. - exp(-den * min(stride, .18) * 13.);
      float shade = .45 * den + density(p + uSunDir * .08, detail) + density(p + uSunDir * .211, 0.)
                    + density(p + uSunDir * .39, 0.);
      vec3 light = dayAmbient * (.53 + .43 * sat((p.y + .31) * 1.7)) + dayDirect * (1.14 * exp(-shade * 1.3) + .07 + phase);
      result += (1. - result.a) * a * vec4(light, 1.);
      if (result.a > .984) break;
    }
    t += stride;
  }
  return result;
#else
  vec3 p = eye + d * ((start + stop) * .5);
  vec3 w = texture2D(uCloudMap, p.xz / ${CLOUD_MAP_KM}).rgb;
  float c = smoothstep(.51, .659, w.r + wLift() + .16 * (w.g - .5));
  float high = smoothstep(.56, .71, wCloudBase(p.xz - d.xz * .26) + wLift() + .24 * (w.b - .5));
  float shade = wCloudBase(p.xz + uSunDir.xz * .482);
  vec3 light = mix(vec3(.385, .473, .61), vec3(1.59, 1.66, 1.78), sat(.51 - d.y * .62 + 1.13 * high + .45 * c - 1.07 * shade));
  return vec4(light, 1.) * max(c, high);
#endif
}
void main() {
  vec3 eye = cameraPosition * (.001 / uMetre);
  eye.xz = wCloudQ(eye.xz);
  eye.y -= uCloudAlt + .45;
  vec3 d = normalize(ray);
  vec2 limits = (vec2(-.545, .545) - eye.y) / (abs(d.y) < .00001 ? .00001 : d.y);
  float start = max(.18, min(limits.x, limits.y));
  float stop = min(start + 11., max(limits.x, limits.y));
  if (stop <= start || start > 90. || uCloudCover <= 0.) {
#ifdef W_MARCH
    gl_FragColor = vec4(0.); return;
#else
    discard;
#endif
  }
#ifdef W_MARCH
  gl_FragColor = cloud(eye, d, start, stop);
#else
  #if CLOUD_STEPS > 0
    vec4 c = texture2D(uDeck, coord);
  #else
    vec4 c = cloud(eye, d, start, stop);
  #endif
  if (c.a < .002) discard;
  float dist = mix(start, stop, .32);
  float opacity = exp(-dist * .026) * (1. - smoothstep(65., 90., start)) * smoothstep(.18, 1.2, dist);
  gl_FragColor = vec4(c.rgb / c.a, c.a * opacity);
  float z = dist * 1000. * uMetre / length(ray);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    gl_FragDepth = log2(z + 1.) * logDepthBufFC * .5;
  #else
    gl_FragDepth = .5 * (1. - projectionMatrix[2].z + projectionMatrix[3].z / z);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#endif
}`;

/** R = weather shared with the ground, GB = fine detail for the one-pass Low deck. */
export function bakeCloudMap(renderer: WebGLRenderer, camera: Camera, volume: Texture): WebGLRenderTarget {
  const rt = new WebGLRenderTarget(1024, 1024, {
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearFilter, depthBuffer: false,
  });
  const material = new ShaderMaterial({
    uniforms: { uVolume: { value: volume } }, vertexShader: cloudVert,
    fragmentShader: `${W_CLOUD_PATTERN}
varying vec2 coord;
void main() {
  gl_FragColor = vec4(wCloudPattern(coord), texture(uVolume, vec3(coord * 39., .74)).r,
                      texture(uVolume, vec3(coord * 28., .23)).g, 1.);
}`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene(); scene.add(quad);
  const prev = renderer.getRenderTarget();
  try { renderer.setRenderTarget(rt); renderer.render(scene, camera); }
  finally { renderer.setRenderTarget(prev); quad.geometry.dispose(); material.dispose(); }
  return rt;
}

/** A fresh picture at half width and height. Nothing from previous frames can trail the jet. */
export class CloudPicture {
  private readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly scene = new Scene();
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  constructor(atmosphere: AtmosphereUniforms) {
    this.quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: atmosphere, vertexShader: cloudVert, fragmentShader: cloudFrag,
      defines: { W_MARCH: '', CLOUD_STEPS: CLOUD_STEPS[2] }, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  render(renderer: WebGLRenderer, camera: Camera, steps: number): Texture {
    const m = this.quad.material;
    if (m.defines.CLOUD_STEPS !== steps) { m.defines.CLOUD_STEPS = steps; m.needsUpdate = true; }
    const { width, height } = renderer.domElement;
    this.target.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    const prev = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    try {
      renderer.setClearAlpha(0); renderer.setRenderTarget(this.target); renderer.render(this.scene, camera);
    } finally { renderer.setRenderTarget(prev); renderer.setClearAlpha(alpha); }
    return this.target.texture;
  }
  dispose(): void { this.quad.geometry.dispose(); this.quad.material.dispose(); this.target.dispose(); }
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
