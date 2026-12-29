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
  BackSide, BufferGeometry, Color, DirectionalLight, PlaneGeometry, Float32BufferAttribute, HemisphereLight, Mesh, MeshLambertMaterial,
  MeshStandardMaterial, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector3, type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { DAY_SUN, DAY_SKY } from './daylight';
import type { Stage } from './stage';
import { ORDER, type EffectUniforms } from './shared';
import type { GraphicsLevel } from './graphics';
import { takesShadows } from './castShadow';
import { createAtmosphereUniforms, W_ATMOS, type AtmosphereUniforms } from './atmosphere';
import { noiseVolume } from './noiseTexture';
import { loadPicture } from './skin';
import valley from '../assets/ground/valley.webp?url';
import districts from '../assets/ground/districts.webp?url';
import loam from '../assets/ground/loam.webp?url';
import { patchLandscape } from './terrain/landscape';
import { GroundCover, relief } from './terrain/groundCover';
import { farmland } from './terrain/farmland';
import { bakeCloudMap, CLOUD_STEPS, CloudPicture, cloudFrag, CloudGovernor, cloudVert, startCloudLevel, type CloudLevel } from './clouds';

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
  /** Sun elevation, degrees. Default 38. */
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
  /** How much the deck's shadow darkens the ground, 0..1. Default 0.62. */
  shadow?: number;
}

/** Cloud detail the last page settled on, so the next page does not start slow again (per page load, not stored). */
let settledClouds: CloudLevel | null = null;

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

const skyFrag = /* glsl */ `
${W_ATMOS}
uniform float uCirrus, uEyeM;
uniform highp sampler3D uVolume;
uniform vec3 uEnvGround;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
#ifdef ENV_CAPTURE
  // The sun is a separate light. Limit the energy of its reflection in the blurred sky.
  vec3 col = min(daySky(d, uSunDir, uEyeM), vec3(2.));
  if (d.y < 0.) col = mix(uEnvGround, col, pow(1. - min(-d.y * 1.4, 1.), 4.));
#else
  vec3 col = atmoSky(d);
  if (uCirrus > 0. && d.y > .005) {
    vec3 eye = cameraPosition * (.001 / uMetre);
    vec2 p = (eye.xz + d.xz * max(1., 11. - eye.y) / d.y) * vec2(.021, .032);
    float w = texture(uVolume, vec3(p, .42)).r + .22 * (texture(uVolume, vec3(p * vec2(1., 4.), .15)).r - .5);
    float cirrus = smoothstep(.55, .81, w) * .42 * smoothstep(.02, .14, d.y);
    col = mix(col, vec3(1.4, 1.41, 1.42), cirrus);
  }
#endif
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the Environment needs from its view: a Stage, or a page's own renderer and scene (the ATFLIR and JDAM range). */
export type EnvironmentHost = Pick<Stage, 'palette' | 'shared' | 'scene' | 'camera' | 'renderer' | 'canvas' | 'onFrame' | 'isOffscreen'>;

export class Environment {
  readonly sunDirection = new Vector3();
  /** Shared world-shader uniforms (sky, haze, clouds, land colours); pass to TerrainMesh so it matches. */
  readonly atmosphere: AtmosphereUniforms;
  readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  readonly ground: Mesh<BufferGeometry, MeshStandardMaterial | MeshLambertMaterial>;
  private readonly groundMats: { high: MeshStandardMaterial; low: MeshLambertMaterial };
  private readonly districts = { value: null as Texture | null };
  readonly clouds: Mesh<BufferGeometry, ShaderMaterial>;
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
  private readonly grid: { uGridColor: { value: Color }; uGridKm: { value: number }; uGridAlpha: { value: number } };
  private readonly capture: Scene;
  private readonly captureSky: Mesh<SphereGeometry, ShaderMaterial>;
  private pmrem: PMREMGenerator | null = null;
  private envMap: WebGLRenderTarget | null = null;
  private cloudMap: WebGLRenderTarget | null = null;
  private readonly cloudPicture: CloudPicture;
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
    const el = ((opts.sunElevationDeg ?? 38) * Math.PI) / 180;
    this.sunDirection.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const atmo = this.atmosphere = createAtmosphereUniforms(p, this.sunDirection, stage.shared.uClock, opts.hazeKm ?? 130);
    this.surface = opts.surface ?? 'sea';
    atmo.uLandMode.value = this.surface === 'land' ? 1 : 0;
    atmo.uMetre.value = opts.unitsPerM ?? 0.001;

    // Sky dome (follows the camera; drawn after the solid world, only where it shows).
    const skyMaterial = (capture: boolean) => new ShaderMaterial({
      uniforms: { ...atmo, uCirrus: { value: opts.cirrus === false ? 0 : 1 }, uEyeM: { value: 0 }, uEnvGround: { value: new Color() } },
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
    for (const m of Object.values(this.groundMats)) patchLandscape(m, { kind: 'ground', atmosphere: atmo, grid: this.grid });
    this.ground = new Mesh(atmo.uMetre.value > .002 ? polarDisc(2000, .08, 96, 152) : polarDisc(2000, 0.05, 26, 48), this.groundMats.high);
    this.ground.receiveShadow = true;
    this.ground.renderOrder = ORDER.ground;
    this.ground.frustumCulled = false;
    stage.scene.add(this.ground);

    const regions = { value: 0 };
    atmo.uRegions = regions; atmo.uDistricts = this.districts;
    void loadPicture(districts, { anisotropy: 1 }).then(t => {
      if (this.gone) { t.dispose(); return; }
      t.wrapS = t.wrapT = RepeatWrapping;
      this.districts.value = t; regions.value = 1;
      this.onChange?.();
    }, e => { console.warn('render: districts unavailable', e); this.loadValley(); });

    // Cumulus deck.
    this.governor = new CloudGovernor(settledClouds ?? startCloudLevel(rendererName(stage.renderer)));
    this.cloudPicture = new CloudPicture(atmo);
    this.clouds = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: { ...atmo, uDeck: { value: null } }, defines: { CLOUD_STEPS: CLOUD_STEPS[this.governor.level] },
      vertexShader: cloudVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false,
    }));
    this.clouds.renderOrder = ORDER.clouds;
    this.clouds.frustumCulled = false;
    this.clouds.visible = false;
    stage.scene.add(this.clouds);
    this.setClouds(opts.clouds ?? true);

    // One sun plus a soft sky fill; the PMREM below adds the sky's light and reflections.
    this.hemi = new HemisphereLight(new Color(...DAY_SKY), new Color(.16, .16, .19), Math.PI);
    this.sun = new DirectionalLight(new Color(...DAY_SUN), Math.PI);
    this.sun.position.copy(this.sunDirection);
    stage.scene.add(this.hemi, this.sun, this.sun.target);

    void noiseVolume().then(volume => {
      if (this.gone) { volume.dispose(); return; }
      atmo.uVolume.value = volume; this.bakeClouds(); this.onChange?.();
    }, e => console.warn('render: weather unavailable', e));
    this.capture = new Scene();
    this.captureSky = new Mesh(new SphereGeometry(50, 32, 16), skyMaterial(true));
    this.capture.add(this.captureSky);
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
  };

  private bakeClouds(): void {
    const volume = this.atmosphere.uVolume.value;
    if (!volume) return;
    try {
      this.cloudMap = bakeCloudMap(this.stage.renderer, this.stage.camera, volume);
      this.atmosphere.uCloudMap.value = this.cloudMap.texture;
    } catch (e) {
      console.warn('render: cloud pattern unavailable', e);
    }
  }

  /** Clouds get simpler on a machine that cannot keep up (clouds.ts). */
  private watchClouds(dt: number): void {
    if (!this.clouds.visible || this.stage.isOffscreen) return;
    const level = this.governor.frame(dt), steps = Math.min(CLOUD_STEPS[level], this.level === 'low' ? 0 : 99), m = this.clouds.material;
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
    const m = this.clouds.material, steps = Math.min(CLOUD_STEPS[this.governor.level], level === 'low' ? 0 : 99);
    if (m.defines!.CLOUD_STEPS !== steps) { m.defines!.CLOUD_STEPS = steps; m.needsUpdate = true; }
  }

  private readonly cover = new GroundCover();
  private valleyRequested = false;
  private loadValley(): void {
    if (this.gone || this.valleyRequested) return;
    this.valleyRequested = true;
    void loadPicture(valley, { anisotropy: 4, flip: true }).then(t => {
      if (this.gone) { t.dispose(); return; }
      t.wrapS = t.wrapT = RepeatWrapping;
      this.atmosphere.uValley.value = t; this.atmosphere.uFields.value = 1;
      this.onChange?.();
    }, e => console.warn('render: fields unavailable', e));
  }
  /** Fetch grain and relief together, only on approach to the ground. */
  private closeGround(): void {
    if (this.soil || typeof createImageBitmap === 'undefined') return;
    this.soil = true;
    void loadPicture(loam, { anisotropy: this.level === 'high' ? 4 : 1, flip: true }).then(t => {
      if (this.gone) { t.dispose(); return; }
      t.wrapS = t.wrapT = RepeatWrapping;
      this.atmosphere.uSoilMap.value = t; this.atmosphere.uSoilOn.value = 1;
      this.onChange?.();
    }, e => console.warn('render: close ground unavailable', e));
  }
  private soil = false;
  private gone = false;
  /** Called when something arrived that a paused view should show. */
  onChange: (() => void) | null = null;

  /** Light of this place for smoke (shaders multiply their smoke colour with it). */
  lightEffects(fx: EffectUniforms): void {
    fx.uSunRgb.value.copy(this.sun.color);
    fx.uSkyRgb.value.setRGB(...DAY_SKY);
    fx.uGroundRgb.value.copy(this.stage.palette.fieldB).multiplyScalar(this.surface === 'land' ? .9 : .5);
  }

  /** Isolated sky capture: never feed the scene's reflection back into itself or draw its shadow map six times. */
  refreshLight(eye: Vector3): void {
    const m = this.clouds.material, steps = m.defines.CLOUD_STEPS as number;
    if (this.clouds.visible && steps && this.cloudMap) {
      m.uniforms.uDeck!.value = this.cloudPicture.render(this.stage.renderer, this.stage.camera, steps);
    }
    const metres = Math.max(0, eye.y / this.atmosphere.uMetre.value);
    // Include the high ground and allow the close picture time to arrive.
    if (metres < 31000 || this.surface === 'land') this.loadValley();
    if (this.surface === 'land' && !this.atmosphere.uFarm.value) {
      const farm = farmland();
      farm.anisotropy = this.level === 'high' ? 4 : 1;
      this.atmosphere.uFarm.value = farm;
    }
    if (metres < 1200 && !this.soil && this.surface === 'land') this.closeGround();
    if (this.surface === 'land') this.cover.update(this.stage.scene, eye, this.atmosphere.uMetre.value, this.level, relief.get(this.atmosphere));
    const y = Math.min(10, metres / 1000);
    if (this.litAt !== null && (Math.abs(y - this.litAt) < 1.5 || this.litWait-- > 0)) return;
    this.litWait = 120; this.litAt = y;
    const u = this.captureSky.material.uniforms;
    u.uEyeM!.value = y * 1000;
    const land = this.surface === 'land';
    const ground = (u.uEnvGround!.value as Color).copy(land ? _earth : _water).lerp(_air, y * .036);
    try {
      this.pmrem ??= new PMREMGenerator(this.stage.renderer);
      const rt = this.pmrem.fromScene(this.capture, 0, 0.1, 100, { size: this.level === 'high' ? 128 : 32 });
      this.envMap?.dispose(); this.envMap = rt;
      this.stage.scene.environment = rt.texture;
      this.stage.scene.environmentIntensity = ENV_INTENSITY;
      // A rough surface sees both the blurred sky and the hemisphere. Fill just the remainder.
      const high = Math.min(y / 6.5, 1.5);
      this.hemi.color.setRGB(...DAY_SKY).sub(_sky.clone().lerp(_aloft, high).multiplyScalar(ENV_INTENSITY));
      this.hemi.groundColor.setRGB(.16, .17, .20).sub(ground.multiplyScalar(ENV_INTENSITY));
    } catch (e) {
      console.warn('render: sky environment map unavailable', e);
    }
  }

  setSurface(s: 'sea' | 'land'): void {
    if (s === this.surface) return;
    this.surface = s;
    this.atmosphere.uLandMode.value = s === 'land' ? 1 : 0;
    this.litAt = null;
  }

  setGrid(on: boolean): void { this.grid.uGridAlpha.value = on ? GRID_ALPHA : 0; }

  setClouds(c: boolean | CloudOptions): void {
    const a = this.atmosphere;
    if (!c) { this.clouds.visible = false; a.uCloudCover.value = 0; return; }
    const o = c === true ? {} : c;
    this.clouds.visible = true;
    a.uCloudAlt.value = (o.altitudeM ?? 2200) / 1000;
    a.uCloudCover.value = Math.min(1, Math.max(0, o.coverage ?? 0.3));
    a.uCloudShadow.value = Math.min(1, Math.max(0, o.shadow ?? 0.62));
    this.clouds.position.y = a.uCloudAlt.value;
  }

  /** Follow the camera (called by the Stage every frame). */
  update(): void {
    const cam = this.stage.camera.position;
    this.sky.position.copy(cam);
    if (this.atmosphere.uMetre.value <= .002) this.ground.position.set(cam.x, 0, cam.z);
    this.clouds.position.x = cam.x; this.clouds.position.z = cam.z;
  }

  dispose(): void {
    this.districts.value?.dispose();
    this.atmosphere.uValley.value?.dispose();
    this.atmosphere.uFarm.value?.dispose();
    this.cloudPicture.dispose(); this.atmosphere.uVolume.value?.dispose();
    this.gone = true; this.atmosphere.uSoilMap.value?.dispose(); this.cover.dispose();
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
const _air = new Color(.205, .344, .53), _earth = new Color(.17, .16, .10), _water = new Color(.06, .10, .14);
const _sky = new Color(.27, .44, .72), _aloft = new Color(.23, .32, .47);
const GRID_ALPHA = 0.16;
export const ENV_INTENSITY = 0.55;
