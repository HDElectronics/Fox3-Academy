/**
 * How a Stage's picture is made.
 * High: the world is drawn into a buffer that can hold "brighter than white", with 4 edge samples; smoke and fire go into a second one that
 * knows how far away everything is; bright things bleed light into their surroundings; one pass turns it into screen
 * colours and hands the depth on, so symbology drawn on top is still hidden by what stands in front of it.
 * Low: the world is drawn straight in screen colours without edge samples, smoke at half size, no bleeding light, stairs softened at the end.
 *
 * Nothing is ever drawn to the canvas with its own smoothing: see screenBuffer.ts (lost draw calls on an NVIDIA driver).
 */
import {
  AddEquation, BufferGeometry, Camera, ClampToEdgeWrapping, Color, CustomBlending, DepthStencilFormat, DepthTexture, Float32BufferAttribute, HalfFloatType, LinearFilter, Mesh, NearestFilter, NoBlending,
  OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Scene, SRGBColorSpace, UnsignedInt248Type, Vector2, WebGLRenderTarget, type DirectionalLight, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import type { GraphicsLevel } from './graphics';
import { LAYER, type EffectUniforms } from './shared';

const VERT = 'in vec3 position;\nout vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'precision highp float;\nin vec2 vUv;\nout vec4 o;\n';
type Uniforms = Record<string, { value: unknown }>;
const pass = (fragmentShader: string, uniforms: Uniforms, blend?: 'add' | 'over', depth = false) => new RawShaderMaterial({
  glslVersion: '300 es', vertexShader: VERT, fragmentShader: HEAD + fragmentShader, uniforms, depthTest: depth, depthWrite: depth, depthFunc: 1 /* AlwaysDepth */, toneMapped: false,
  blending: blend ? CustomBlending : NoBlending, ...(blend ? { blendEquation: AddEquation, blendSrc: OneFactor, blendDst: blend === 'add' ? OneFactor : OneMinusSrcAlphaFactor } : {}),
});

/** Screen colours from light: Khronos PBR Neutral with a longer shoulder, and fire that turns yellow, then white, not pink. */
const TONE = /* glsl */ `
vec3 warm(vec3 c) { float hot = max(0.0, c.r - 0.9), k = 1.0 - exp(-hot * 0.22); if (c.r > c.g) { c.g = mix(c.g, c.r, k * 0.55); c.b = mix(c.b, c.r, k * k * 0.42); } return c; }
vec3 tone(vec3 c) { float x = min(c.r, min(c.g, c.b)), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off; float p = max(c.r, max(c.g, c.b)); const float s = 0.72; if (p < s) return c; float d = 1.0 - s, n = 1.0 - d * d / (p + d - s); c *= n / p; float g = 1.0 - 1.0 / (0.085 * (p - n) + 1.0); return mix(c, vec3(n), g); }
vec3 srgb(vec3 c) { c = max(c, 0.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;
const JOIN = /* glsl */ `uniform sampler2D uWorld, uFx; uniform float uFxOn;
vec3 whole(vec2 uv) { vec3 c = texture(uWorld, uv).rgb; if (uFxOn > 0.5) { vec4 f = texture(uFx, uv); c = c * (1.0 - f.a) + f.rgb; } return min(c, vec3(220.0)); }
`;
const SMOOTH = /* glsl */ `
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
/** Soften stairs along strong edges (edges the hardware samples cannot see: clouds; on Low, all of them). */
#define SOFTEN(GET, uv, px, c) { float n = luma(GET(uv + vec2(0.0, px.y))), s = luma(GET(uv - vec2(0.0, px.y))), e = luma(GET(uv + vec2(px.x, 0.0))), w = luma(GET(uv - vec2(px.x, 0.0))), m = luma(c); \
  float lo = min(m, min(min(n, s), min(e, w))), hi = max(m, max(max(n, s), max(e, w))); \
  if (hi - lo > max(0.05, hi * 0.12)) { vec2 d = vec2(-(n - s), e - w); d = clamp(d / (min(abs(d.x), abs(d.y)) + 0.03), -6.0, 6.0) * px; c = 0.5 * (GET(uv + d * 0.17) + GET(uv - d * 0.17)); } }
`;

const LINEAR = { minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false } as const;
const depthTexture = (w: number, h: number) => { const t = new DepthTexture(w, h, UnsignedInt248Type); t.format = DepthStencilFormat; t.minFilter = t.magFilter = NearestFilter; return t; };
/** A buffer materials draw into with screen colours and tone mapping, like the canvas (see screenBuffer.ts). */
const screenTarget = (w: number, h: number, samples: number, withDepth: boolean) => {
  const t = new WebGLRenderTarget(w, h, { ...LINEAR, samples, depthBuffer: true, stencilBuffer: true, colorSpace: SRGBColorSpace, internalFormat: 'RGBA8', ...(withDepth ? { depthTexture: depthTexture(w, h) } : { resolveDepthBuffer: false, resolveStencilBuffer: false }) });
  (t as WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true; return t;
};

export class Picture {
  /** High: light; Low: screen colours. Its depth is what smoke is cut against. */
  private world: WebGLRenderTarget | null = null;
  private fx: WebGLRenderTarget | null = null;
  /** High only: the finished picture symbology is drawn onto. */
  private out: WebGLRenderTarget | null = null;
  private blooms: WebGLRenderTarget[] = [];
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly quad: Mesh;
  private readonly first = pass(`${JOIN}uniform vec2 uPx;
    vec3 soft(vec2 uv) { vec3 c = whole(uv); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12); }
    void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += soft(vUv + uPx * vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0)); o = vec4(c * 0.25, 1.0); }`,
    { uWorld: { value: null }, uFx: { value: null }, uFxOn: { value: 0 }, uPx: { value: new Vector2() } });
  private readonly down = pass(`uniform sampler2D uSrc; uniform vec2 uPx;
    void main() { vec3 c = texture(uSrc, vUv).rgb * 0.25; for (int i = 0; i < 4; i++) c += texture(uSrc, vUv + uPx * vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0)).rgb * 0.1875; o = vec4(c, 1.0); }`, { uSrc: { value: null }, uPx: { value: new Vector2() } });
  private readonly up = pass(`uniform sampler2D uSrc; uniform vec2 uPx;
    void main() { vec3 c = texture(uSrc, vUv).rgb * 4.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (i != 0 || j != 0) c += texture(uSrc, vUv + uPx * vec2(float(i), float(j))).rgb * (i == 0 || j == 0 ? 2.0 : 1.0); o = vec4(c / 16.0, 1.0); }`, { uSrc: { value: null }, uPx: { value: new Vector2() } }, 'add');
  private readonly develop = pass(`${JOIN}${TONE}${SMOOTH}uniform sampler2D uBloom, uDepthIn; uniform vec2 uPx;
    vec3 lit(vec2 uv) { return srgb(tone(warm(whole(uv) + texture(uBloom, uv).rgb * 0.0085))); }
    void main() { vec3 c = lit(vUv); SOFTEN(lit, vUv, uPx, c) float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; o = vec4(c + g / 255.0, 1.0); gl_FragDepth = texture(uDepthIn, vUv).r; }`,
    { uWorld: { value: null }, uFx: { value: null }, uFxOn: { value: 0 }, uBloom: { value: null }, uDepthIn: { value: null }, uPx: { value: new Vector2() } }, undefined, true);
  /** Low: smoke laid over finished screen colours. */
  private readonly lay = pass(`${TONE}uniform sampler2D uFx; void main() { vec4 f = texture(uFx, vUv); float k = clamp(max(f.a, max(f.r, max(f.g, f.b))), 0.0, 1.0); if (k < 0.003) discard; o = vec4(srgb(tone(warm(f.rgb / k))) * k, f.a); }`, { uFx: { value: null } }, 'over');
  private readonly copy = pass(`uniform sampler2D uSrc; void main() { o = vec4(texture(uSrc, vUv).rgb, 1.0); }`, { uSrc: { value: null } });
  private readonly copySoft = pass(`${SMOOTH}uniform sampler2D uSrc; uniform vec2 uPx; vec3 get(vec2 uv) { return texture(uSrc, uv).rgb; } void main() { vec3 c = get(vUv); SOFTEN(get, vUv, uPx, c) o = vec4(c, 1.0); }`, { uSrc: { value: null }, uPx: { value: new Vector2() } });
  private w = 0; private h = 0;

  constructor(private readonly renderer: WebGLRenderer, private readonly uniforms: EffectUniforms, private level: GraphicsLevel) {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new Mesh(g, this.copy); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }

  /** Drawing-buffer pixels. */
  setSize(w: number, h: number): void { w = Math.max(1, w); h = Math.max(1, h); if (w === this.w && h === this.h && this.world) return; this.w = w; this.h = h; this.build(); }
  setLevel(level: GraphicsLevel): void { if (level === this.level) return; this.level = level; if (this.w) this.build(); }

  private build(): void {
    this.free(); const { w, h } = this, high = this.level === 'high', samples = Math.min(4, this.renderer.capabilities.maxSamples), half = { ...LINEAR, type: HalfFloatType, depthBuffer: false } as const;
    if (high) {
      this.world = new WebGLRenderTarget(w, h, { ...LINEAR, type: HalfFloatType, samples, depthBuffer: true, stencilBuffer: true, depthTexture: depthTexture(w, h) });
      this.out = screenTarget(w, h, samples, false);
      for (let i = 0, bw = w, bh = h; i === 0 || (i < 7 && Math.min(bw, bh) > 4); i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.blooms.push(new WebGLRenderTarget(bw, bh, half)); }
    } else this.world = screenTarget(w, h, 0, true);
    const k = high ? 1 : 2; this.fx = new WebGLRenderTarget(Math.ceil(w / k), Math.ceil(h / k), half);
  }

  private draw(m: RawShaderMaterial, to: WebGLRenderTarget | null, clear: boolean): void { const r = this.renderer; this.quad.material = m; r.setRenderTarget(to); r.autoClear = clear; r.render(this.scene, this.camera); }

  /** The whole picture. `effects`: smoke and fire, drawn only when it shows something. */
  render(scene: Scene, effects: Scene, camera: PerspectiveCamera): void {
    const r = this.renderer, auto = r.autoClear, counts = r.info.autoReset, shadows = r.shadowMap.autoUpdate, mask = camera.layers.mask, matrices = scene.matrixWorldAutoUpdate, high = this.level === 'high', world = this.world!, fx = this.fx!, U = this.uniforms;
    if (counts) r.info.reset(); r.info.autoReset = false;
    try {
      camera.layers.set(LAYER.world); r.autoClear = true; r.setRenderTarget(world); r.render(scene, camera);
      r.shadowMap.autoUpdate = false; const some = shows(effects);
      if (some) {
        U.uDepth.value = world.depthTexture; U.uHasDepth.value = 1; U.uFar.value = camera.far; U.uFxSize.value.set(fx.width, fx.height); effects.environment = null;
        const was = r.getClearAlpha(); r.setClearAlpha(0); r.setRenderTarget(fx); r.getClearColor(_c); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(_c, was); r.autoClear = false; r.render(effects, camera); U.uDepth.value = null; U.uHasDepth.value = 0;
      }
      if (high) {
        for (const u of [this.first.uniforms, this.develop.uniforms]) { u.uWorld!.value = world.texture; u.uFx!.value = fx.texture; u.uFxOn!.value = some ? 1 : 0; }
        const B = this.blooms, px = (m: RawShaderMaterial, w: number, h: number) => (m.uniforms.uPx!.value as Vector2).set(1 / w, 1 / h);
        px(this.first, this.w, this.h); this.draw(this.first, B[0]!, true);
        for (let i = 1; i < B.length; i++) { this.down.uniforms.uSrc!.value = B[i - 1]!.texture; px(this.down, B[i - 1]!.width, B[i - 1]!.height); this.draw(this.down, B[i]!, true); }
        for (let i = B.length - 1; i > 0; i--) { this.up.uniforms.uSrc!.value = B[i]!.texture; px(this.up, B[i]!.width, B[i]!.height); this.draw(this.up, B[i - 1]!, false); }
        this.develop.uniforms.uBloom!.value = B[0]!.texture; this.develop.uniforms.uDepthIn!.value = world.depthTexture; px(this.develop, this.w, this.h); this.draw(this.develop, this.out!, true);
      } else if (some) { this.lay.uniforms.uFx!.value = fx.texture; this.draw(this.lay, world, false); }
      const done = high ? this.out! : world; camera.layers.set(LAYER.symbology); scene.matrixWorldAutoUpdate = false; const back = scene.background; scene.background = null; r.autoClear = false; r.setRenderTarget(done); r.render(scene, camera); scene.background = back;
      const last = high ? this.copy : this.copySoft; last.uniforms.uSrc!.value = done.texture; if (!high) (last.uniforms.uPx!.value as Vector2).set(1 / this.w, 1 / this.h); this.draw(last, null, true);
    } finally { camera.layers.mask = mask; scene.matrixWorldAutoUpdate = matrices; r.setRenderTarget(null); r.autoClear = auto; r.info.autoReset = counts; r.shadowMap.autoUpdate = shadows; }
  }

  private free(): void { for (const t of [this.world, this.fx, this.out]) { t?.depthTexture?.dispose(); t?.dispose(); } for (const b of this.blooms) b.dispose(); this.blooms = []; this.world = this.fx = this.out = null; }
  dispose(): void { this.free(); this.quad.geometry.dispose(); for (const m of [this.first, this.down, this.up, this.develop, this.lay, this.copy, this.copySoft]) m.dispose(); }
}

/** Is there anything to draw in the smoke layer? */
export function shows(effects: Scene): boolean { return effects.children.some(function seen(o): boolean { return o.visible && ((o as Mesh).isMesh === true || o.children.some(seen)); }); }

/**
 * A second, small view of the same scene (HUD glass, TV and pod pictures) as linear light clamped to 0..1, read back by its owner:
 * the world, then smoke and fire cut against this view's own depth. No symbology.
 */
export class SideView {
  readonly target: WebGLRenderTarget;
  private readonly fx: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly quad: Mesh;
  private readonly lay = pass('uniform sampler2D uFx; void main() { o = texture(uFx, vUv); }', { uFx: { value: null } }, 'over');
  constructor(w: number, h: number) {
    this.target = new WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: true, depthTexture: depthTexture(w, h) }); this.fx = new WebGLRenderTarget(w, h, { ...LINEAR, type: HalfFloatType, depthBuffer: false });
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad = new Mesh(g, this.lay); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  setSize(w: number, h: number): void { this.target.setSize(w, h); this.fx.setSize(w, h); }
  render(renderer: WebGLRenderer, scene: Scene, effects: Scene, uniforms: EffectUniforms, camera: PerspectiveCamera): void {
    const r = renderer, prev = r.getRenderTarget(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate, mask = camera.layers.mask;
    try {
      camera.layers.set(LAYER.world); r.autoClear = true; r.setRenderTarget(this.target);
      // The Stage draws the sun's shadow; only a view made before its first frame has to do it.
      if (!scene.children.some(o => (o as DirectionalLight).isDirectionalLight && o.castShadow && !(o as DirectionalLight).shadow.map)) r.shadowMap.autoUpdate = false; r.render(scene, camera);
      if (shows(effects)) {
        uniforms.uDepth.value = this.target.depthTexture; uniforms.uHasDepth.value = 1; uniforms.uFar.value = camera.far; uniforms.uFxSize.value.set(this.fx.width, this.fx.height);
        const a = r.getClearAlpha(); r.getClearColor(_c); r.setClearColor(0, 0); r.setRenderTarget(this.fx); r.clear(true, false, false); r.setClearColor(_c, a); r.autoClear = false; r.render(effects, camera); uniforms.uDepth.value = null; uniforms.uHasDepth.value = 0;
        this.lay.uniforms.uFx!.value = this.fx.texture; r.setRenderTarget(this.target); r.render(this.scene, _cam);
      }
    } finally { camera.layers.mask = mask; r.autoClear = auto; r.shadowMap.autoUpdate = shadows; r.setRenderTarget(prev); }
  }
  dispose(): void { this.target.depthTexture?.dispose(); this.target.dispose(); this.fx.dispose(); this.lay.dispose(); this.quad.geometry.dispose(); }
}
const _c = new Color(), _cam = new Camera();
