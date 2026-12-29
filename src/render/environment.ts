/**
 * Environment: a clear high-altitude day. A deep-blue zenith over a bright warm-white horizon band with a sun disc
 * and glow and a few high cirrus streaks; a stylised earth far below (sea with a coastline and sun glint, or land:
 * a field patchwork with woods and lakes) under a faint km grid; a broken cumulus deck that shadows the ground;
 * altitude-aware aerial perspective that fades everything into the horizon colour. One sun (directional) plus a
 * hemisphere fill and a small PMREM of the same sky light every model, so jets have a sky to reflect.
 *
 * Shading lives in atmosphere.ts and is shared with the attack terrain. All values are drawing choices.
 */
import {
  BackSide, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, HemisphereLight, Mesh, MeshLambertMaterial,
  MeshStandardMaterial, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector3, type Object3D, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import type { Stage } from './stage';
import { ORDER, type EffectUniforms } from './shared';
import type { GraphicsLevel } from './graphics';
import { takesShadows } from './castShadow';
import { createAtmosphereUniforms, fastNoise, patchSurface, W_ATMOS, W_NOISE_FAST, type AtmosphereUniforms } from './atmosphere';
import { loadPicture } from './skin';
import soilColor from '../assets/ground/soil-color.webp?url';
import soilRelief from '../assets/ground/soil-height.webp?url';
import { bakeCloudMap, CLOUD_STEPS, CLOUD_THICK_KM, cloudFrag, CloudGovernor, cloudVert, startCloudLevel, type CloudLevel } from './clouds';

export interface EnvironmentOptions {
  /** 'sea' (default: open water with a coastline) or 'land' (fields, woods and lakes). */
  surface?: 'sea' | 'land';
  /** Faint km grid on the surface. Default true. */
  grid?: boolean;
  /** Grid spacing in km. Default 10 (every fifth line slightly stronger). */
  gridKm?: number;
  /** Broken cumulus deck. Default true (2200 m, coverage 0.3); false for none. */
  clouds?: boolean | CloudOptions;
  /** High cirrus streaks painted on the sky. Default true. */
  cirrus?: boolean;
  /** Sun azimuth, degrees clockwise from north. Default 140. */
  sunAzimuthDeg?: number;
  /** Sun elevation, degrees. Default 40. */
  sunElevationDeg?: number;
  /** Sea-level visibility scale (km) at which haze reaches ~63 %; thinner with altitude. Default 130. */
  hazeKm?: number;
  /** Scene units per metre, for the grain of close ground. Default 0.001 (a kilometre scene). */
  unitsPerM?: number;
}

export interface CloudOptions {
  /** Altitude of the cloud base in metres; the tops reach about 900 m higher (CLOUD_THICK_KM). Default 2200. */
  altitudeM?: number;
  /** 0..1, default 0.3. */
  coverage?: number;
  /** How much the deck's shadow darkens the ground, 0..1. Default 0.42. */
  shadow?: number;
}

/** Cloud detail the last page settled on, so the next page does not start slow again (per page load, not stored). */
let settledClouds: CloudLevel | null = null;

/** Both faces of the cloud slab: the disc at height 0 and again at `height`. */
export function slabFaces(radius: number, inner: number, rings: number, segments: number, height: number): BufferGeometry {
  const g = polarDisc(radius, inner, rings, segments);
  const p = Array.from(g.getAttribute('position').array), n = p.length / 3, idx = Array.from(g.index!.array);
  g.dispose();
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute([...p, ...p.map((v, i) => (i % 3 === 1 ? height : v))], 3));
  out.setIndex([...idx, ...idx.map(i => i + n)]);
  out.computeBoundingSphere();
  return out;
}

/** Disc in the xz plane, rings growing geometrically from `inner` to `radius` (km): dense near the eye, cheap far out. */
export function polarDisc(radius: number, inner: number, rings: number, segments: number): BufferGeometry {
  const pos: number[] = [0, 0, 0], nrm: number[] = [0, 1, 0], idx: number[] = [];
  const k = Math.pow(radius / inner, 1 / (rings - 1));
  for (let r = 0; r < rings; r++) {
    const rad = inner * Math.pow(k, r);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      nrm.push(0, 1, 0);
    }
  }
  const at = (r: number, s: number) => 1 + r * segments + (s % segments);
  for (let s = 0; s < segments; s++) idx.push(0, at(0, s + 1), at(0, s));
  for (let r = 0; r < rings - 1; r++) for (let s = 0; s < segments; s++) {
    const a = at(r, s), b = at(r, s + 1), c = at(r + 1, s), d = at(r + 1, s + 1);
    idx.push(a, b, c, b, d, c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w; // on the far plane: every solid thing hides it
}`;

const skyFrag = fastNoise(/* glsl */ `
${W_NOISE_FAST}
${W_ATMOS}
uniform float uCirrus;
uniform float uSunDisc;
uniform vec3 uEnvGround;
varying vec3 vDir;
float wCirrus(vec3 d) {
  if (d.y < 0.012) return 0.0;
  vec2 q = d.xz / (d.y + 0.06) * 5.0;
  q = mat2(0.87, 0.49, -0.49, 0.87) * q;
  float streak = wFbm5(vec2(q.x * 0.3, q.y * 1.9) + 3.0);
  float mask = wFbm3(q * 0.11 + 9.0);
  return smoothstep(0.52, 0.82, streak) * smoothstep(0.5, 0.72, mask) * smoothstep(0.012, 0.16, d.y);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = atmoSky(d);
#ifdef ENV_CAPTURE
  // Lighting capture: the ground below (lit albedo) fading into the haze toward the horizon.
  if (d.y < 0.0) col = mix(uEnvGround, col, pow(1.0 - min(-d.y * 1.4, 1.0), 4.0));
#else
  if (uCirrus > 0.0) {
    float c = wCirrus(d) * uCirrus;
    col = mix(col, uHorizon * 1.04 + atmoGlow(d) * 1.5, c * 0.32);
  }
  float s = dot(d, uSunDir);
  col += uSunGlow * (smoothstep(0.99990, 0.99995, s) * uSunDisc + pow(max(s, 0.0), 900.0) * 0.6);
#endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`);

/** What the Environment needs from its view: a Stage, or a page's own renderer and scene (the ATFLIR and JDAM range). */
export type EnvironmentHost = Pick<Stage, 'palette' | 'shared' | 'scene' | 'camera' | 'renderer' | 'canvas' | 'onFrame' | 'isOffscreen'>;

export class Environment {
  readonly sunDirection = new Vector3();
  /** Shared world-shader uniforms (sky, haze, clouds, land colours); pass to TerrainMesh so it matches. */
  readonly atmosphere: AtmosphereUniforms;
  readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  readonly ground: Mesh<BufferGeometry, MeshStandardMaterial | MeshLambertMaterial>;
  private readonly groundMats: { high: MeshStandardMaterial; low: MeshLambertMaterial };
  readonly clouds: Mesh<BufferGeometry, ShaderMaterial>;
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  private readonly grid: { uGridColor: { value: Color }; uGridKm: { value: number }; uGridAlpha: { value: number } };
  private readonly capture: Scene;
  private readonly captureSky: Mesh<SphereGeometry, ShaderMaterial>;
  private pmrem: PMREMGenerator | null = null;
  private envMap: WebGLRenderTarget | null = null;
  private cloudMap: WebGLRenderTarget | null = null;
  private readonly governor: CloudGovernor;
  private surface: 'sea' | 'land';
  private level: GraphicsLevel = 'high';
  /** Eye height (km) the mirror picture was taken at; null: not from the real place yet. */
  private litAt: number | null = null;
  private litWait = 0;
  private off: () => void;
  private stage: EnvironmentHost;

  constructor(stage: EnvironmentHost, opts: EnvironmentOptions = {}) {
    this.stage = stage;
    const p = stage.palette;
    const az = ((opts.sunAzimuthDeg ?? 140) * Math.PI) / 180;
    const el = ((opts.sunElevationDeg ?? 40) * Math.PI) / 180;
    this.sunDirection.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const atmo = this.atmosphere = createAtmosphereUniforms(p, this.sunDirection, stage.shared.uClock, opts.hazeKm ?? 130);
    this.surface = opts.surface ?? 'sea';
    atmo.uLandMode.value = this.surface === 'land' ? 1 : 0;
    atmo.uMetre.value = opts.unitsPerM ?? 0.001;

    // Sky dome (follows the camera; drawn after the solid world, only where it shows).
    const skyMaterial = (capture: boolean) => new ShaderMaterial({
      uniforms: { ...atmo, uCirrus: { value: opts.cirrus === false ? 0 : 1 }, uSunDisc: { value: 9 }, uEnvGround: { value: new Color() } },
      vertexShader: skyVert, fragmentShader: skyFrag, defines: capture ? { ENV_CAPTURE: '' } : {},
      side: BackSide, depthWrite: false, depthTest: true,
    });
    this.sky = new Mesh(new SphereGeometry(1500, 48, 24), skyMaterial(false));
    this.sky.renderOrder = ORDER.sky;
    this.sky.frustumCulled = false;
    stage.scene.add(this.sky);

    // Surface at altitude 0: lit like every other model, procedural albedo and haze (atmosphere.ts).
    this.grid = {
      uGridColor: { value: p.horizon.clone().lerp(p.missile, 0.5) },
      uGridKm: { value: opts.gridKm ?? 10 },
      uGridAlpha: { value: opts.grid === false ? 0 : GRID_ALPHA },
    };
    this.groundMats = { high: takesShadows(new MeshStandardMaterial({ roughness: 0.96, metalness: 0 })), low: takesShadows(new MeshLambertMaterial()) };
    for (const m of Object.values(this.groundMats)) patchSurface(m, { kind: 'ground', atmosphere: atmo, grid: this.grid });
    this.ground = new Mesh(polarDisc(2000, 0.05, 26, 48), this.groundMats.high);
    this.ground.renderOrder = ORDER.ground;
    this.ground.frustumCulled = false;
    stage.scene.add(this.ground);

    // Cumulus deck.
    this.governor = new CloudGovernor(settledClouds ?? startCloudLevel(rendererName(stage.renderer)));
    this.clouds = new Mesh(
      slabFaces(300, 0.05, 20, 48, CLOUD_THICK_KM),
      new ShaderMaterial({
        uniforms: {
          ...atmo,
          uCloudLit: { value: p.cloudLit.clone().multiply(p.sunlight).multiplyScalar(1.08) },
          uCloudDark: { value: p.cloudShade.clone() },
          uCloudThick: { value: CLOUD_THICK_KM },
        },
        defines: { CLOUD_STEPS: CLOUD_STEPS[this.governor.level] },
        vertexShader: cloudVert, fragmentShader: cloudFrag,
        transparent: true, depthWrite: false, side: DoubleSide,
      }),
    );
    this.clouds.renderOrder = ORDER.clouds;
    this.clouds.frustumCulled = false;
    this.clouds.visible = false;
    stage.scene.add(this.clouds);
    this.setClouds(opts.clouds ?? true);

    // One sun plus a soft sky fill; the PMREM below adds the sky's light and reflections.
    this.hemi = new HemisphereLight(p.skyMid.clone().lerp(p.horizon, 0.4), p.fieldB.clone().multiplyScalar(0.6), HEMI_INTENSITY);
    this.sun = new DirectionalLight(p.sunlight.clone(), SUN_INTENSITY);
    this.sun.position.copy(this.sunDirection);
    stage.scene.add(this.hemi, this.sun, this.sun.target);

    this.bakeClouds();
    this.capture = new Scene();
    this.captureSky = new Mesh(new SphereGeometry(50, 32, 16), skyMaterial(true));
    this.capture.add(this.captureSky);
    this.updateEnvMap();
    // A restored WebGL context comes back with an empty environment map: capture it again.
    stage.canvas.addEventListener('webglcontextrestored', this.onRestored);

    this.off = stage.onFrame(dt => { this.watchClouds(dt); this.update(); }, { priority: 400, always: true });
  }

  private readonly onRestored = () => {
    this.litAt = null;
    // The old generator and map died with the lost context; disposing them would touch dead GL objects.
    this.pmrem = null;
    this.envMap = null;
    this.cloudMap = null;
    this.bakeClouds();
    this.updateEnvMap();
  };

  private bakeClouds(): void {
    try {
      this.cloudMap = bakeCloudMap(this.stage.renderer, this.stage.camera);
      this.atmosphere.uCloudMap.value = this.cloudMap.texture;
    } catch (e) {
      console.warn('render: cloud pattern unavailable', e);
    }
  }

  /** Clouds get simpler on a machine that cannot keep up (clouds.ts). */
  private watchClouds(dt: number): void {
    if (!this.clouds.visible || this.stage.isOffscreen) return;
    const level = this.governor.frame(dt), steps = Math.min(CLOUD_STEPS[level], this.level === 'low' ? CLOUD_STEPS[1] : 99), m = this.clouds.material;
    if (m.defines!.CLOUD_STEPS === steps) return;
    settledClouds = level;
    m.defines!.CLOUD_STEPS = steps;
    m.needsUpdate = true;
  }

  /** Fewer cloud steps and a smaller mirror picture on Low. */
  setLevel(level: GraphicsLevel): void {
    if (level === this.level) return;
    this.level = level; this.litAt = null;
    this.ground.material = this.groundMats[level];
    if (this.soil) this.closeGround();
    const m = this.clouds.material, steps = Math.min(CLOUD_STEPS[this.governor.level], level === 'low' ? CLOUD_STEPS[1] : 99);
    if (m.defines!.CLOUD_STEPS !== steps) { m.defines!.CLOUD_STEPS = steps; m.needsUpdate = true; }
  }

  /** Fetch the close-ground pictures once, when a scene on High wants to stand near the ground. */
  private closeGround(): void {
    const a = this.atmosphere;
    if (this.soil) { a.uSoilOn.value = this.level === 'high' && a.uSoilMap.value ? 1 : 0; return; }
    if (this.level !== 'high' || typeof createImageBitmap === 'undefined') return;
    this.soil = true;
    void Promise.all([loadPicture(soilColor, { srgb: true, anisotropy: 8 }), loadPicture(soilRelief, { grey: true, anisotropy: 4 })]).then(([c, r]) => {
      if (this.gone) { c.dispose(); r.dispose(); return; }
      for (const t of [c, r]) t.wrapS = t.wrapT = RepeatWrapping;
      a.uSoilMap.value = c; a.uSoilRelief.value = r; a.uSoilOn.value = this.level === 'high' ? 1 : 0;
      this.onChange?.();
    }, e => console.warn('render: close ground unavailable', e));
  }
  private soil = false;
  private gone = false;
  /** Called when something arrived that a paused view should show. */
  onChange: (() => void) | null = null;

  /** Light of this place for smoke (shaders multiply their smoke colour with it). */
  lightEffects(fx: EffectUniforms): void {
    fx.uSunRgb.value.copy(this.sun.color).multiplyScalar(SUN_INTENSITY / Math.PI);
    fx.uSkyRgb.value.setRGB(.30, .43, .66);
    fx.uGroundRgb.value.copy(this.stage.palette.fieldB).multiplyScalar(this.surface === 'land' ? .9 : .5);
  }

  /**
   * Take the mirror picture from the real place: sky, clouds and the ground below at the eye's height, without anything else.
   * Called before every draw; it only works when the eye has climbed or dropped a good deal, and at most every two seconds.
   */
  refreshLight(eye: Vector3): void {
    const y = Math.max(0.02, eye.y);
    if (y < 1200 * this.atmosphere.uMetre.value && !this.soil) this.closeGround();
    if (this.litAt !== null && Math.abs(y - this.litAt) < 0.4 + 0.35 * this.litAt) return;
    if (this.litAt !== null && this.litWait-- > 0) return;
    this.litWait = 120; this.litAt = y;
    const scene = this.stage.scene, own = new Set<Object3D>([this.sky, this.ground, this.clouds]), hidden = scene.children.filter(o => o.visible && !own.has(o)), a = this.atmosphere, deep = [a.uZenith.value, a.uSkyMid.value], kept = deep.map(c => c.clone()), disc = this.sky.material.uniforms.uSunDisc!, sun = disc.value as number;
    hidden.forEach(o => { o.visible = false; });
    // The sun is a light of its own; the deep zenith would tint every shaded surface navy.
    disc.value = 0; deep.forEach(c => c.lerp(_air, .66));
    const at = new Vector3(eye.x, y, eye.z), places = [this.sky, this.ground, this.clouds].map(o => o.position.clone());
    this.sky.position.copy(at); this.ground.position.set(at.x, 0, at.z); this.clouds.position.x = at.x; this.clouds.position.z = at.z;
    try {
      this.pmrem ??= new PMREMGenerator(this.stage.renderer);
      const old = this.envMap, light = [this.sun.visible, this.hemi.visible]; this.sun.visible = this.hemi.visible = true;
      this.envMap = this.pmrem.fromScene(scene, 0, 0.0004, 2000, { size: this.level === 'high' ? 256 : 64, position: at });
      [this.sun.visible, this.hemi.visible] = light as [boolean, boolean];
      old?.dispose(); scene.environment = this.envMap.texture; scene.environmentIntensity = 1.05;
      // Air light from all round takes the edge off the shade.
      this.hemi.color.setRGB(.86, .92, 1); this.hemi.groundColor.copy(this.stage.palette.fieldB).lerp(_glare, .35); this.hemi.intensity = y < 0.3 ? .75 : .95;
      // The land lies open to the whole sky already: with the full mirror light on top it would look milky.
      this.groundMats.high.envMapIntensity = LAND_MIRROR;
    } catch (e) { console.warn('render: mirror picture unavailable', e); }
    disc.value = sun; deep.forEach((c, i) => c.copy(kept[i]!)); hidden.forEach(o => { o.visible = true; });
    [this.sky, this.ground, this.clouds].forEach((o, i) => o.position.copy(places[i]!));
  }

  /** Re-capture the sky (and the ground colour below it) into the scene's environment map. */
  private updateEnvMap(): void {
    const p = this.stage.palette;
    const below = this.surface === 'land'
      ? p.fieldB.clone().lerp(p.forest, 0.3)
      : p.seaDeep.clone().lerp(p.fieldB, 0.3);
    (this.captureSky.material.uniforms.uEnvGround.value as Color).copy(below).multiplyScalar(0.9).lerp(p.airHaze, 0.25);
    try {
      this.pmrem ??= new PMREMGenerator(this.stage.renderer);
      const rt = this.pmrem.fromScene(this.capture, 0, 0.1, 100, { size: 64 });
      this.envMap?.dispose();
      this.envMap = rt;
      this.stage.scene.environment = rt.texture;
      this.stage.scene.environmentIntensity = ENV_INTENSITY;
    } catch (e) {
      // No float render targets: models keep the sun and hemisphere light.
      console.warn('render: sky environment map unavailable', e);
    }
  }

  setSurface(s: 'sea' | 'land'): void {
    if (s === this.surface) return;
    this.surface = s;
    this.atmosphere.uLandMode.value = s === 'land' ? 1 : 0;
    this.litAt = null;
    this.updateEnvMap();
  }

  setGrid(on: boolean): void { this.grid.uGridAlpha.value = on ? GRID_ALPHA : 0; }

  setClouds(c: boolean | CloudOptions): void {
    const a = this.atmosphere;
    if (!c) { this.clouds.visible = false; a.uCloudCover.value = 0; return; }
    const o = c === true ? {} : c;
    this.clouds.visible = true;
    a.uCloudAlt.value = (o.altitudeM ?? 2200) / 1000;
    a.uCloudCover.value = Math.min(1, Math.max(0, o.coverage ?? 0.3));
    a.uCloudShadow.value = Math.min(1, Math.max(0, o.shadow ?? 0.42));
    this.clouds.position.y = a.uCloudAlt.value;
  }

  /** Follow the camera (called by the Stage every frame). */
  update(): void {
    const cam = this.stage.camera.position;
    this.sky.position.copy(cam);
    this.ground.position.set(cam.x, 0, cam.z);
    this.clouds.position.x = cam.x; this.clouds.position.z = cam.z;
  }

  dispose(): void {
    this.gone = true; this.atmosphere.uSoilMap.value?.dispose(); this.atmosphere.uSoilRelief.value?.dispose();
    this.off();
    this.stage.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.groundMats.high.dispose(); this.groundMats.low.dispose();
    for (const m of [this.sky, this.ground, this.clouds, this.captureSky]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
    if (this.stage.scene.environment === this.envMap?.texture) this.stage.scene.environment = null;
    this.envMap?.dispose(); this.envMap = null;
    this.pmrem?.dispose(); this.pmrem = null;
    this.cloudMap?.dispose(); this.cloudMap = null;
    this.hemi.removeFromParent(); this.sun.removeFromParent(); this.sun.target.removeFromParent();
    this.sun.dispose(); this.hemi.dispose();
  }
}

/** Name of the graphics card, or '' when the browser hides it. */
function rendererName(r: WebGLRenderer): string {
  const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
}

/** Share of the mirror light that far land and water take. */
export const LAND_MIRROR = 0.45;
const _air = new Color(.50, .57, .64), _glare = new Color(.8, .8, .75);
const GRID_ALPHA = 0.16;
const SUN_INTENSITY = 3.0;
const HEMI_INTENSITY = 0.35;
const ENV_INTENSITY = 0.9;
