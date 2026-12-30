/**
 * Afterburner flames: one short flame at each engine nozzle, drawn only while the burner is lit. The nozzles are
 * found in the loaded exterior model by material name and measured there, so a rebuilt model needs no numbers here.
 * A drawing choice (length, colour, flicker), not engine data.
 */
import { Box3, Group, Matrix4, Mesh, Vector3, type Material, type Object3D } from 'three';
import type { Effects } from './effects';

/** One nozzle in the jet's own frame (model metres, nose along -z): centre of its aft rim and rim radius. */
export interface Nozzle { x: number; y: number; z: number; r: number }

/** Flame length in nozzle radii. */
export const FLAME_LENGTH_R = 12.7;
const NOZZLE_NAME = /nozzle|exhaust/i;
/** The aft rim: vertices within this many metres of the nozzle's aft end. */
const RIM_M = 0.3;
/** Anything smaller than this radius (m) is not a fighter's nozzle. */
const MIN_NOZZLE_M = 0.25;

const _p = new Vector3(), _m = new Matrix4(), _box = new Box3(), _size = new Vector3();

/**
 * Nozzles of a jet model: the parts whose material is called nozzle or exhaust, split into a left and a right engine
 * when they lie on both sides of the centreline. Empty while the exterior has not loaded.
 */
export function findNozzles(jet: Object3D): Nozzle[] {
  jet.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(jet.matrixWorld).invert();
  // A painted exterior names its nozzles (metres of its own file).
  let named: Nozzle[] | null = null;
  jet.traverse(o => {
    const list = (o.userData as { nozzles?: Nozzle[] }).nozzles;
    if (named || !list?.length) return;
    _m.multiplyMatrices(inv, o.matrixWorld); const k = _m.getMaxScaleOnAxis();
    named = list.map(n => { _p.set(n.x, n.y, n.z).applyMatrix4(_m); return { x: _p.x, y: _p.y, z: _p.z, r: n.r * k }; });
  });
  if (named) return named;
  const pts: Vector3[] = [];
  jet.traverse(o => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position')) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as (Material | undefined)[];
    const wanted = mats.map(m => NOZZLE_NAME.test(m?.name ?? ''));
    if (!wanted.includes(true) && !NOZZLE_NAME.test(mesh.name)) return;
    _m.multiplyMatrices(inv, mesh.matrixWorld);
    const pos = mesh.geometry.getAttribute('position');
    const all = !wanted.includes(false) || !mesh.geometry.groups.length;
    const add = (i: number) => pts.push(_p.fromBufferAttribute(pos, i).applyMatrix4(_m).clone());
    if (all) { for (let i = 0; i < pos.count; i++) add(i); return; }
    const idx = mesh.geometry.index;
    for (const g of mesh.geometry.groups) if (wanted[g.materialIndex ?? 0]) for (let k = g.start; k < g.start + g.count; k++) add(idx ? idx.getX(k) : k);
  });
  if (pts.length < 3) return [];
  const rim = (part: Vector3[]) => {
    const aft = Math.max(...part.map(p => p.z));
    _box.setFromPoints(part.filter(p => p.z > aft - RIM_M)).getSize(_size);
    return { x: (_box.min.x + _box.max.x) / 2, y: (_box.min.y + _box.max.y) / 2, z: aft, r: (_size.x + _size.y) / 4, round: _size.x / Math.max(1e-6, _size.y) };
  };
  // Two engines when each side is about as wide as it is high; half of a single round nozzle is half as wide.
  const twin = (from: number) => {
    const left = pts.filter(p => p.x < -from), right = pts.filter(p => p.x > from);
    const sides = left.length > 2 && right.length > 2 ? [rim(left), rim(right)] : [];
    return sides.length && sides.every(s => s.round > 0.72 && s.r > MIN_NOZZLE_M) ? sides : null;
  };
  // Second try without the centreline: a hook or a stinger may share the nozzles' metal.
  const span = Math.max(...pts.map(p => Math.abs(p.x))), one = rim(pts);
  const found = twin(0) ?? (one.r > MIN_NOZZLE_M ? [one] : twin(span * 0.3) ?? []);
  return found.filter(n => n.r < 1.5).map(({ x, y, z, r }) => ({ x, y, z, r }));
}

/** A marker on the model, with the actual light drawn in the Stage's smoke pass. */
export class BurnerFlames extends Group {
  nozzles: readonly Nozzle[] = [];
  constructor(private fx: Effects) { super(); this.visible = false; }

  update(lit: boolean, t: number): void {
    const jet = this.parent;
    this.visible = false;
    if (!lit || !jet?.visible) return;
    if (!this.nozzles.length) this.nozzles = findNozzles(jet);
    for (const { x,y,z,r } of this.nozzles) {
      this.fx.plume(jet,x,y,z-.025*r,r,r*FLAME_LENGTH_R,t);
      this.visible = true;
    }
  }
  /** 1 while a flame is drawn: the jet's nozzle glows with it. */
  get lit(): number { return this.visible ? 1 : 0; }

  override dispose(): void { this.removeFromParent(); }
}
