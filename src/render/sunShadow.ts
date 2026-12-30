/**
 * One sun shadow picture that follows what the viewer looks at: the loaded exterior largest on screen, with its neighbours when
 * they stand close. Far models are too small for their own shade to be seen. Ground takes the shadow where a scene lets it
 * (`receiveShadow`), e.g. under vehicles.
 */
import { MathUtils, Vector3, type DirectionalLight, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import { exteriors, type AssetVisual } from './assets';
import type { GraphicsLevel } from './graphics';

/** Half width (units) kept around the focus, as a multiple of its radius, and the most the picture may cover. */
const ROOM = 1.12, WIDEST = 0.055;
/** Below this share of the view's height a model's own shade is not worth drawing. */
const SMALLEST = 0.012;

export interface ShadowCaster { at: Vector3; r: number }
/** Middle and half width that hold the main caster and every other one that fits within `widest`. Pure. */
export function coverCasters(main: ShadowCaster, others: readonly ShadowCaster[], widest: number, out: ShadowCaster): ShadowCaster {
  out.at.copy(main.at); out.r = main.r;
  for (const o of others) {
    const d = out.at.distanceTo(o.at);
    if (d + o.r <= out.r) continue;
    const r = (d + o.r + out.r) / 2;
    if (r > widest) continue;
    out.at.lerp(o.at, d > 0 ? (r - out.r) / d : 0); out.r = r;
  }
  return out;
}

export class SunShadow {
  private readonly cover: ShadowCaster = { at: new Vector3(), r: 0 };
  private last: AssetVisual | null = null;
  private settled = 0;
  private level: GraphicsLevel;

  constructor(private readonly sun: DirectionalLight, level: GraphicsLevel) {
    this.level = level; sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.00002; sun.shadow.intensity = 0; this.setLevel(level);
  }

  setLevel(level: GraphicsLevel): void {
    this.level = level;
    const n = level === 'high' ? 3072 : 768, s = this.sun.shadow;
    s.radius = level === 'high' ? 2 : 1.2;
    if (s.mapSize.x !== n) { s.mapSize.set(n, n); s.map?.dispose(); s.map = null; }
  }

  /** Call before every draw, after the camera is placed. `toSun`: unit vector toward the sun. */
  update(scene: Scene, camera: PerspectiveCamera, toSun: Vector3): void {
    const forward = camera.getWorldDirection(_f);
    const k = 1 / Math.tan((camera.getEffectiveFOV() * Math.PI) / 360), found: { v: AssetVisual; at: Vector3; r: number; size: number }[] = [];
    for (const v of exteriors) {
      if (!v.ready || !shown(v, scene)) continue;
      // Update the matrix before reading scale: the first frame of a newly loaded jet matters.
      const at = v.getWorldPosition(new Vector3());
      const r = v.worldRadius(); if (r <= 0) continue;
      // The flattened copies for the landing lesson have virtually no thickness.
      // Their enlarged outlines must not pull the sun camera down onto the runway.
      const scale = v.matrixWorld.getMaxScaleOnAxis();
      if (Math.abs(v.matrixWorld.determinant()) < .0001 * scale ** 3) continue;
      const d = Math.max(at.distanceTo(camera.position), r * 0.5);
      // What stands behind the viewer counts a little: its shadow can still fall into the picture.
      const behind = _d.copy(at).sub(camera.position).dot(forward) < -r;
      found.push({ v, at, r, size: (r / d) * k * (behind ? 0.2 : 1) });
    }
    // Prefer the previous focus among similar candidates, but don't let that
    // preference change the strength of its shadow on the next frame.
    const cutoff = this.level === 'high' ? SMALLEST : .029;
    let main, best = 0;
    for (const f of found) {
      const score = f.size * (f.v === this.last ? 1.3 : 1);
      if (f.size > cutoff && score > best) { main = f; best = score; }
    }
    const s = this.sun.shadow;
    // The shaders always read a shadow picture: an empty one must exist even when nothing casts.
    if (!s.map) s.needsUpdate = true;
    if (!main) { this.last = null; s.intensity = 0; s.autoUpdate = false; return; }
    this.last = main.v; s.intensity = MathUtils.smoothstep(main.size, cutoff, cutoff * 1.45); s.autoUpdate = true;
    const c = coverCasters(main, found.filter(f => f !== main && f.size > SMALLEST * 0.4).sort((a, b) => b.size - a.size), Math.max(WIDEST, main.r * 10), this.cover), half = c.r * ROOM;
    // Whole steps of size, so the shadow's texels do not swim while the picture grows and shrinks a little.
    const step = Math.pow(1.25, Math.ceil(Math.log(half) / Math.log(1.25)));
    if (step !== this.settled) { const q = s.camera; q.left = q.bottom = -step; q.right = q.top = step; q.near = step * 0.05; q.far = step * 12; q.updateProjectionMatrix(); this.settled = step; }
    // Express bias in shadow texels, including scenes authored at ten times the usual scale.
    s.normalBias = 2.4 * step / s.mapSize.x;
    s.bias = -.34 / s.mapSize.x;
    this.sun.target.position.copy(c.at); this.sun.position.copy(c.at).addScaledVector(toSun, step * 4); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
  }
}
const _d = new Vector3(), _f = new Vector3();
function shown(o: Object3D, scene: Scene): boolean { let p: Object3D | null = o; while (p) { if (!p.visible) return false; if (p === scene) return true; p = p.parent; } return false; }
