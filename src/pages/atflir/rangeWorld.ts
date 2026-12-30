/** The shared world (sky, sun, fields, haze, clouds, woods) around the depot in the range view of ATFLIR and JDAM. */
import { Scene, type PerspectiveCamera, type WebGLRenderer } from 'three';
import { Effects } from '../../render/effects';
import { Picture } from '../../render/picture';
import { Environment, ENV_INTENSITY } from '../../render/environment';
import { graphicsLevel } from '../../render/graphics';
import { daylightToneMapping } from '../../render/daylight';
import { paletteFromTheme } from '../../render/palette';
import { createEffectUniforms, createSharedUniforms } from '../../render/shared';
import { UNIT_PER_M } from '../../render/units';
import { Woods, type TreeSpot } from '../../render/woods';
import type { Theme } from '../../ui/theme';

/** Same sun as the depot's own light, so the shadows keep their place. Degrees. */
const SUN = { azimuth: 222, elevation: 55 } as const;

/** Clumps of trees outside the fence and off the roads (range.ts: fence at ±200 / ±135 m, roads at z 155 and x 180, -140). */
export function rangeTrees(n = 260): TreeSpot[] {
  let seed = 4711;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const out: TreeSpot[] = [];
  while (out.length < n) {
    const a = rnd() * Math.PI * 2, r = 330 + rnd() * 900, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    for (let k = 0; k < 8 && out.length < n; k++) {
      const x = cx + (rnd() - 0.5) * 60, z = cz + (rnd() - 0.5) * 60;
      if ((Math.abs(x) < 235 && Math.abs(z) < 190) || Math.abs(z - 155) < 28 || (Math.abs(x - 180) < 26 && z < 160)) continue;
      out.push([x, z, 0.6 + rnd() * 0.7]);
    }
  }
  return out;
}

export class RangeWorld {
  private readonly env: Environment;
  private readonly woods: Woods;
  private readonly shared = createSharedUniforms();
  private readonly effects = new Scene();
  private readonly fx = createEffectUniforms();
  private readonly picture: Picture;
  readonly impacts: Effects;
  private readonly near: number;
  private readonly far: number;
  private on = true;

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly camera: PerspectiveCamera, theme: Theme) {
    const palette = paletteFromTheme(theme);
    this.near = camera.near; this.far = camera.far;
    this.env = new Environment({
      palette, shared: this.shared, scene, camera, renderer, canvas: renderer.domElement, isOffscreen: false, onFrame: () => () => {},
    }, { surface: 'land', grid: false, hazeKm: 60, clouds: { altitudeM: 2600, coverage: 0.24, shadow: 0.3 }, sunAzimuthDeg: SUN.azimuth, sunElevationDeg: SUN.elevation });
    this.env.setLevel(graphicsLevel());
    this.env.lightEffects(this.fx);
    this.picture = new Picture(renderer, this.fx, graphicsLevel());
    this.impacts = new Effects({ camera, effects: this.effects, env: this.env, fx: this.fx,
      pxPerUnit: distance => renderer.domElement.clientHeight * camera.projectionMatrix.elements[5] / (2 * distance),
    });
    // The depot's sun shadows, as its own light casts them.
    const sun = this.env.sun, c = sun.shadow.camera;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(graphicsLevel() === 'high' ? 2048 : 1024);
    c.left = -0.48; c.right = 0.48; c.top = 0.48; c.bottom = -0.48; c.near = 0.05; c.far = 2;
    sun.shadow.bias = -0.00015; sun.shadow.normalBias = 0.0008;
    this.env.ground.receiveShadow = true;
    this.woods = new Woods(rangeTrees(), palette, this.env.atmosphere);
    this.woods.scale.setScalar(UNIT_PER_M);
    scene.add(this.woods);
    this.apply();
  }

  get visible(): boolean { return this.on; }
  set visible(v: boolean) { if (v !== this.on) { this.on = v; this.apply(); } }

  private apply(): void {
    const e = this.env;
    for (const o of [e.sky, e.ground, e.clouds, e.sun, e.hemi, this.woods]) o.visible = this.on;
    this.scene.environmentIntensity = this.on ? ENV_INTENSITY : 0;
    this.camera.near = this.near; this.camera.far = this.on ? 2500 : this.far;
    this.camera.updateProjectionMatrix();
  }

  /** Follow the camera and drift the clouds; `dt` seconds. */
  render(dt: number): void {
    this.renderer.toneMapping = daylightToneMapping();
    this.shared.uClock.value += dt; this.env.update(); this.env.refreshLight(this.camera.position);
    this.impacts.commit();
    const canvas = this.renderer.domElement;
    this.picture.setSize(canvas.width, canvas.height);
    this.picture.render(this.scene, this.effects, this.camera);
  }

  dispose(): void {
    this.impacts.dispose(); this.picture.dispose();
    this.woods.dispose();
    this.env.sun.shadow.dispose();
    this.env.dispose();
  }
}
