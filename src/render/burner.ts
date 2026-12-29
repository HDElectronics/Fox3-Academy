/**
 * Afterburner flames: one short flame at each engine nozzle, drawn only while the burner is lit. The nozzles are
 * found in the loaded exterior model by material name and measured there, so a rebuilt model needs no numbers here.
 * A drawing choice (length, colour, flicker), not engine data.
 */
import {
  AddEquation, Box3, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  ShaderMaterial, Vector3, type Material, type Object3D,
} from 'three';
import type { Palette } from './palette';
import { FRAG_END, FRAG_PRELUDE, ORDER, VERT_END, VERT_PRELUDE, type SharedUniforms } from './shared';

/** One nozzle in the jet's own frame (model metres, nose along -z): centre of its aft rim and rim radius. */
export interface Nozzle { x: number; y: number; z: number; r: number }

/** Flame length in nozzle radii. */
export const FLAME_LENGTH_R = 9;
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

const vert = /* glsl */ `
${VERT_PRELUDE}
attribute float aAlong;
attribute float aRim;
varying float vAlong;
varying float vRim;
varying vec3 vN;
varying vec3 vV;
varying vec3 vAxis;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vAlong = aAlong;
  vRim = aRim;
  vN = normalMatrix * normal;
  vAxis = normalMatrix * vec3(0.0, 0.0, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
  ${VERT_END}
}`;

const frag = /* glsl */ `
${FRAG_PRELUDE}
uniform vec3 uCore;
uniform vec3 uFlame;
uniform vec3 uTail;
uniform float uPower;
uniform float uClock;
varying float vAlong;
varying float vRim;
varying vec3 vN;
varying vec3 vV;
varying vec3 vAxis;
void main() {
  float flick = 0.92 + 0.08 * sin(uClock * 71.0) * sin(uClock * 43.0 + 1.3);
  float a;
  vec3 col;
  if (vRim >= 0.0) {
    // The glowing nozzle opening.
    a = 0.95 * (1.0 - 0.45 * vRim * vRim);
    col = mix(uCore, uFlame, vRim * vRim * 0.8);
  } else {
    float t = vAlong;
    vec3 v = normalize(vV);
    float face = abs(dot(normalize(vN), v)), along = abs(dot(normalize(vAxis), v));
    // Dense where the eye looks through the middle of the flame, with a few brighter knots that fade downstream.
    float knots = 0.72 + 0.28 * cos(t * 26.0) * (1.0 - t);
    // Along the flame's axis (a chase camera) the eye looks through all of it at once.
    a = mix(pow(face, 1.6), 0.6, pow(along, 6.0)) * pow(1.0 - t, 1.25) * knots * 0.95;
    col = mix(mix(uCore, uFlame, smoothstep(0.0, 0.3, t)), uTail, smoothstep(0.35, 1.0, t));
  }
  a *= uPower * flick;
  if (a < 0.004) discard;
  // Mostly added light, but it also covers a little of what is behind: the flame still reads against a bright sky.
  gl_FragColor = vec4(col * a * 0.85, a * 0.72);
  ${FRAG_END}
}`;

/** Flame shells and glowing openings for a set of nozzles, in the jet's frame. */
export function flameGeometry(nozzles: readonly Nozzle[], rings = 10, sides = 14): BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], along: number[] = [], rim: number[] = [], idx: number[] = [];
  for (const n of nozzles) {
    const L = n.r * FLAME_LENGTH_R, base = pos.length / 3;
    const radius = (t: number) => n.r * (0.86 + 0.22 * Math.sin(Math.min(1, t * 3.2) * Math.PI) * (1 - t)) * (1 - 0.82 * t ** 1.5);
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, r = radius(t);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
        pos.push(n.x + c * r, n.y + d * r, n.z + t * L); nrm.push(c, d, 0.08); along.push(t); rim.push(-1);
        if (i < rings) { const p = base + i * sides + s, q = base + i * sides + ((s + 1) % sides); idx.push(p, q, p + sides, q, q + sides, p + sides); }
      }
    }
    const mid = pos.length / 3;
    pos.push(n.x, n.y, n.z - 0.02); nrm.push(0, 0, 1); along.push(0); rim.push(0);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      pos.push(n.x + Math.cos(a) * n.r * 0.86, n.y + Math.sin(a) * n.r * 0.86, n.z - 0.02); nrm.push(0, 0, 1); along.push(0); rim.push(1);
      idx.push(mid, mid + 1 + s, mid + 1 + ((s + 1) % sides));
    }
  }
  const g = new BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nrm, 3], ['aAlong', along, 1], ['aRim', rim, 1]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  g.setIndex(idx);
  return g;
}

/** Seconds to light or put out the burner on screen. */
const LIGHT_S = 0.25;

/** Flames of one jet. Add it to the jet (it follows its pose and drawn size) and call `update` every frame. */
export class BurnerFlames extends Mesh<BufferGeometry, ShaderMaterial> {
  nozzles: readonly Nozzle[] = [];
  private power = 0;
  private tries = 0;

  constructor(shared: SharedUniforms, palette: Palette) {
    super(new BufferGeometry(), new ShaderMaterial({
      uniforms: {
        uClock: shared.uClock, uPower: { value: 0 }, uCore: { value: palette.missile.clone().lerp(palette.caution, 0.7) },
        uFlame: { value: palette.caution.clone().lerp(palette.warning, 0.35) }, uTail: { value: palette.warning.clone().lerp(palette.caution, 0.25) },
      },
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    this.name = 'burner';
    this.visible = false;
    this.frustumCulled = false;
    this.renderOrder = ORDER.trails;
  }

  /** `lit`: burner on now. `dt`: seconds since the last call (0 while paused: shows the final state at once). */
  update(lit: boolean, dt: number): void {
    const want = lit ? 1 : 0;
    this.power = dt > 0 ? this.power + Math.max(-dt / LIGHT_S, Math.min(dt / LIGHT_S, want - this.power)) : want;
    if (this.power > 0 && !this.nozzles.length && this.parent && this.tries++ % 20 === 0) {
      // Not found yet: the exterior is still loading. The flames are not part of the search.
      this.nozzles = findNozzles(this.parent);
      if (this.nozzles.length) { this.geometry.dispose(); this.geometry = flameGeometry(this.nozzles); }
    }
    this.material.uniforms.uPower!.value = this.power;
    this.visible = this.power > 0.01 && this.nozzles.length > 0;
  }

  get lit(): number { return this.visible ? this.power : 0; }

  override dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.removeFromParent();
    super.dispose();
  }
}
