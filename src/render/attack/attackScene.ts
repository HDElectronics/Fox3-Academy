/**
 * Ground-attack scene for the Su-25T pages: height-map terrain wired as `world.terrain`, ground units on it,
 * air-to-ground weapons in flight (Vikhr and rocket smoke, bombs, gun tracers), impacts, the laser line from the
 * jet to the Shkval aim point while lasing, the Shkval field-of-view cone and (optional) the lock gimbal volume,
 * target marks (MarkLayer: JTAC smoke, laser spot, IR pointer) and the optional attack geometry (IP, target, heading wedge).
 * It reads the World and never changes it (except installing the terrain hook in the constructor / setWorld).
 */
import { alive, burst, effectsFor, type Burst } from '../effects';
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import type { World } from '../../sim/world';
import type { AgWeapon, Aircraft, EntityId } from '../../sim/types';
import type { AgWeaponId } from '../../data/types';
import { AG_WEAPONS } from '../../data/agWeapons';
import { shkvalAimPoint, shkvalFovDeg } from '../../sim/shkval';
import { D2R, dirFrom } from '../../sim/math';
import type { Stage } from '../stage';
import type { WorldView } from '../worldView';
import { LineBatch } from '../lines';
import { Shape, SymbolLayer } from '../symbols';
import { ORDER } from '../shared';
import { UNIT_PER_M } from '../units';
import { TerrainMesh, TerrainProps, type HeightField } from '../terrain';
import { GroundUnitLayer } from './groundUnits';
import { terrainHook } from './terrainHook';
import { AssetVisual } from '../assets';
import { sideColor } from '../palette';
import { MarkLayer } from './marks';
import { ContactShadows } from '../contactShadows';

export interface AttackLayers {
  /** Laser line jet → aim point while ЛД is on. */
  laser: boolean;
  /** Shkval field-of-view cone and ground footprint. */
  fov: boolean;
  /** Shkval lock gimbal volume (±35° azimuth, +15..−85° elevation), 5 km shell. */
  gimbal: boolean;
  /** Screen-size markers over ground units (visible from far away). */
  markers: boolean;
  smoke: boolean;
  /** Target marks (MarkLayer): smoke columns, laser spot, IR pointer. */
  marks: boolean;
  /** Markers over friendly (blue) ground units. */
  friendlies: boolean;
}

/** Attack geometry drawn on the ground in the overlay (hidden in the TV). Headings in degrees true. */
export interface AttackGeometry {
  ip?: { x: number; z: number };
  target?: { x: number; z: number };
  /** Allowed final attack headings, clockwise from `[0]` to `[1]` (e.g. [350, 20] crosses north). Needs `target`. */
  attackHeadingDeg?: [number, number];
}

/** Length of the drawn attack-heading wedge (m). */
export const WEDGE_LENGTH_M = 8000;

/**
 * Approach bearings (degrees true, from the target out toward the attacking jet) for the allowed final attack
 * headings `fromDeg` → `toDeg` clockwise: a jet on heading h comes from bearing h + 180. Sampled every
 * `stepDeg` or finer; both ends included.
 */
export function approachBearingsDeg(fromDeg: number, toDeg: number, stepDeg = 5): number[] {
  const norm = (d: number) => ((d % 360) + 360) % 360;
  let span = norm(toDeg - fromDeg);
  if (span === 0 && norm(toDeg) === norm(fromDeg) && toDeg !== fromDeg) span = 360;
  const n = Math.max(1, Math.ceil(span / stepDeg));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(norm(fromDeg + (span * i) / n + 180));
  return out;
}

export interface AttackSceneOptions {
  field: HeightField;
  /** The attack jet whose Shkval and laser are drawn. */
  shooterId?: EntityId | null;
  layers?: Partial<AttackLayers>;
  /** TerrainProps density (0 = none). Default 0.5. */
  propDensity?: number;
}

interface Puff { x: number; y: number; z: number; t0: number; life: number; s0: number; s1: number; a: number }

const MOTOR_S: Partial<Record<AgWeaponId, number>> = { vikhr: 30, kh25ml: 6, kh29l: 6, kh29t: 6, kh58: 8, s8: 1.2, s13: 1.4 };
const LOCK_GIMBAL = { az: 35, up: 15, down: -85 };
const SUN_FALLBACK = { x: 0.49, y: 0.64, z: -0.59 };
/** Sky reflection kept on ground vehicles (environment-map intensity factor). */
const UNIT_ENV_INTENSITY = 0.35;

/** A metre-scale reviewed store with a synchronous procedural fallback. */
export class AgStoreVisual extends Group {
  private readonly asset: AssetVisual | null;
  private readonly forward = new Vector3(0, 0, -1);
  private readonly direction = new Vector3();

  constructor(type: Exclude<AgWeaponId, 'gun25t'>, geometry: BufferGeometry, material: Material, onReady?: () => void) {
    super();
    const fallback = new Mesh(geometry, material);
    // APKWS's library asset is the LAU-131 carriage pod, never a flying rocket.
    this.asset = type === 'apkws' ? null : new AssetVisual(type, { onReady: () => { fallback.visible = false; onReady?.(); } });
    this.add(fallback);
    if (this.asset) this.add(this.asset);
  }

  /** Imported stores point down −Z; keep their nose on the current flight direction. */
  setVelocity(velocity: Vector3): void {
    if (velocity.lengthSq() > 1) this.quaternion.setFromUnitVectors(this.forward, this.direction.copy(velocity).normalize());
  }

  override dispose(): void {
    this.asset?.dispose();
    this.removeFromParent();
  }
}

export class AttackScene {
  readonly root = new Group();
  readonly overlay = new Group();
  readonly terrain: TerrainMesh;
  readonly props: TerrainProps;
  readonly units: GroundUnitLayer;
  /** Soft shadows under ground units (also in the TV picture). */
  readonly shadows = new ContactShadows();
  readonly layers: AttackLayers;
  private world: World;
  private shooterId: EntityId | null;
  private readonly weapons = new Group();
  private readonly wMeshes = new Map<EntityId, { mesh: AgStoreVisual; lastPuff: number }>();
  private readonly geo: Record<'missile' | 'bomb' | 'rocket', CylinderGeometry>;
  private readonly wMat: MeshBasicMaterial;
  private readonly lines: LineBatch;
  private readonly symbols: SymbolLayer;
  private readonly marks: SymbolLayer;
  /** Target marks (smoke is a real scene object so the TV shows it; laser and IR are truth-only). */
  readonly markLayer: MarkLayer;
  private geometry: AttackGeometry | null = null;
  private geoSegs = new Float32Array(0);
  private geoSegN = 0;
  private impacts: Burst[] = [];
  private puffs: Puff[] = [];
  private evCursor = 0;
  private focusClock = 0;
  private readonly offs: (() => void)[] = [];
  private readonly v = new Vector3();
  private disposed = false;

  constructor(private readonly stage: Stage, world: World, private view: WorldView | null, opts: AttackSceneOptions) {
    this.world = world;
    effectsFor(stage);
    this.shooterId = opts.shooterId ?? null;
    this.layers = { laser: true, fov: true, gimbal: false, markers: true, smoke: true, marks: true, friendlies: true, ...opts.layers };
    world.terrain = terrainHook(opts.field);
    const p = stage.palette;
    this.root.name = 'attack-root';
    this.root.scale.setScalar(UNIT_PER_M);
    // Attack jets fly at 1.5–3 km: keep the cumulus well above them, sparse, with a light shadow.
    stage.env?.setSurface('land');
    stage.env?.setClouds({ altitudeM: 4600, coverage: 0.22, shadow: 0.18 });
    this.terrain = new TerrainMesh(opts.field, p, { lodDistancesM: [6000, 16000], atmosphere: stage.env?.atmosphere });
    this.props = new TerrainProps(opts.field, p, { density: opts.propDensity ?? 0.5, viewDistanceM: 6000, atmosphere: stage.env?.atmosphere });
    this.units = new GroundUnitLayer(p, () => stage.requestRender());
    this.geo = {
      missile: new CylinderGeometry(0.13, 0.13, 3, 6).rotateX(Math.PI / 2),
      bomb: new CylinderGeometry(0.2, 0.2, 2.2, 8).rotateX(Math.PI / 2),
      rocket: new CylinderGeometry(0.06, 0.06, 1.6, 5).rotateX(Math.PI / 2),
    };
    this.wMat = new MeshBasicMaterial({ color: p.smoke.clone().lerp(p.sun, 0.4) });
    this.root.add(this.terrain, this.props, this.units, this.shadows, this.weapons);
    stage.scene.add(this.root);

    this.overlay.name = 'attack-overlay';
    this.lines = new LineBatch(stage.shared, { capacity: 256 });
    this.symbols = new SymbolLayer(stage.shared, { capacity: 900 });
    this.marks = new SymbolLayer(stage.shared, { capacity: 96, depthTest: false, renderOrder: ORDER.overlay });
    this.overlay.add(this.lines, this.symbols, this.marks);
    stage.scene.add(this.overlay);
    this.markLayer = new MarkLayer(stage.shared, p);
    stage.scene.add(this.markLayer);
    this.evCursor = world.events.length;

    this.offs.push(stage.onFrame(() => this.sync(), { priority: 110, always: true }));
    this.setFocusNow();
  }

  /** Swap the World (drill restart). Installs the same terrain hook on the new world. */
  setWorld(world: World, field?: HeightField): void {
    world.terrain = field ? terrainHook(field) : this.world.terrain;
    this.world = world;
    this.evCursor = world.events.length;
    this.units.reset();
    for (const w of this.wMeshes.values()) w.mesh.dispose();
    this.wMeshes.clear();
    this.impacts = [];
    this.puffs = [];
    this.markLayer.reset();
    this.setGeometry(this.geometry);
    this.setFocusNow();
  }

  setView(view: WorldView | null): void { this.view = view; }
  setShooter(id: EntityId | null): void { this.shooterId = id; }
  setLayer(k: keyof AttackLayers, on: boolean): void { this.layers[k] = on; }

  /** Scene objects the Shkval TV picture must not show (symbology, the tactical layer with the own jet, clouds). */
  tvHidden(): Object3D[] {
    const out: Object3D[] = [this.overlay, this.markLayer.truth];
    if (this.view) out.push(this.view.group);
    if (this.stage.env) out.push(this.stage.env.clouds);
    return out;
  }

  /**
   * Draw (or clear with null) the attack geometry on the ground: an IP marker, a target cross and the wedge of
   * allowed final attack headings (radials and an arc out to WEDGE_LENGTH_M, on the approach side of the target).
   * Ground heights are sampled once here; call again after setWorld with a different terrain.
   */
  setGeometry(g: AttackGeometry | null): void {
    this.geometry = g;
    const segs: number[] = [];
    const U = UNIT_PER_M, lift = 12;
    const at = (x: number, z: number): [number, number, number] => [x * U, (this.world.groundHeight(x, z) + lift) * U, z * U];
    const path = (pts: [number, number][], stepM: number, dash = 0) => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / stepM));
        for (let k = 0; k < n; k++) {
          const a = at(ax + (bx - ax) * k / n, az + (bz - az) * k / n), b = at(ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n);
          segs.push(...a, ...b, dash);
        }
      }
    };
    const off = (p: { x: number; z: number }, brgDeg: number, r: number): [number, number] =>
      [p.x + Math.sin(brgDeg * D2R) * r, p.z - Math.cos(brgDeg * D2R) * r];
    if (g?.ip) {
      const ring: [number, number][] = [];
      for (let a = 0; a <= 360; a += 30) ring.push(off(g.ip, a, 300));
      path(ring, 200);
    }
    if (g?.target) {
      path([off(g.target, 45, 150), off(g.target, 225, 150)], 100);
      path([off(g.target, 135, 150), off(g.target, 315, 150)], 100);
      if (g.attackHeadingDeg) {
        const brg = approachBearingsDeg(g.attackHeadingDeg[0], g.attackHeadingDeg[1], 5);
        const t = g.target;
        path([off(t, brg[0]!, 400), off(t, brg[0]!, WEDGE_LENGTH_M)], 400, 12);
        path([off(t, brg[brg.length - 1]!, 400), off(t, brg[brg.length - 1]!, WEDGE_LENGTH_M)], 400, 12);
        path(brg.map(b => off(t, b, WEDGE_LENGTH_M)), 400, 12);
      }
    }
    this.geoSegs = new Float32Array(segs);
    this.geoSegN = segs.length / 7;
  }

  /**
   * Painted vehicles read matte: the reviewed models carry metal-like PBR values that mirror the bright sky in the
   * environment map, washing them out against the ground in the TV and pod pictures. Runs on every model,
   * including late-loading assets.
   */
  private mattUnits(): void {
    this.units.traverse(o => {
      const mats = (o as Mesh).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        if (m instanceof MeshStandardMaterial && m.envMapIntensity !== UNIT_ENV_INTENSITY) m.envMapIntensity = UNIT_ENV_INTENSITY;
      }
    });
  }

  private shooter(): Aircraft | null {
    const a = this.shooterId ? this.world.aircraft.get(this.shooterId) : undefined;
    return a && a.ag ? a : null;
  }

  private setFocusNow(): void {
    const ac = this.shooter();
    const aim = ac ? shkvalAimPoint(this.world, ac) : null;
    const f = aim ?? ac?.pos ?? { x: 0, z: 0 };
    this.terrain.setFocus(f.x, f.z);
    this.props.setFocus(f.x, f.z);
  }

  private sync(): void {
    if (this.disposed) return;
    const w = this.world, t = w.t, pal = this.stage.palette;
    this.units.sync(w.groundUnits.values());
    this.shadows.sync(w.groundUnits.values(), this.stage.env?.sunDirection ?? SUN_FALLBACK);

    // Weapons in flight.
    const seen = new Set<EntityId>();
    this.lines.reset();
    for (const wp of w.agWeapons.values()) {
      if (!wp.alive) continue;
      seen.add(wp.id);
      this.syncWeapon(wp, t);
    }
    for (const [id, it] of this.wMeshes) if (!seen.has(id)) { it.mesh.dispose(); this.wMeshes.delete(id); }

    // Impacts.
    const ev = w.events;
    if (this.evCursor > ev.length) this.evCursor = 0;
    for (; this.evCursor < ev.length; this.evCursor++) {
      const e = ev[this.evCursor]!;
      if (e.type !== 'ag-impact') continue;
      const [x, y, z] = e.pos;
      const kind = AG_WEAPONS[e.weapon].kind;
      const hit = kind === 'gun' || kind === 'rocket' ? kind : 'bomb';
      this.impacts.push(burst(hit, { x, y: w.groundHeight(x,z), z }, e.t, kind === 'bomb' ? 1 : hit === 'bomb' ? .64 : 1));
    }
    this.impacts = this.impacts.filter(b => alive(b,t));
    if (this.layers.smoke) {
      const fx = effectsFor(this.stage);
      for (const b of this.impacts) fx.show(b,t);
      for (const u of w.groundUnits.values()) {
        if (!u.alive && u.diedAt !== null) fx.show(burst('fire', u.pos, u.diedAt),t);
      }
    }

    // Laser, field of view, gimbal.
    const ac = this.shooter();
    const sh = ac?.ag?.shkval;
    if (ac && sh?.on && ac.alive) {
      const aim = shkvalAimPoint(w, ac);
      const ax = ac.pos.x * UNIT_PER_M, ay = ac.pos.y * UNIT_PER_M, az = ac.pos.z * UNIT_PER_M;
      if (this.layers.laser && sh.laserOn && aim) {
        this.lines.seg(ax, ay - 0.002, az, aim.x * UNIT_PER_M, aim.y * UNIT_PER_M, aim.z * UNIT_PER_M,
          pal.warning.r, pal.warning.g, pal.warning.b, 0.95, pal.warning.r, pal.warning.g, pal.warning.b, 0.95, 2, 14, 90, 0.6);
      }
      if (this.layers.fov) {
        const fov = shkvalFovDeg(sh.zoom);
        const R = aim ? ac.pos.distanceTo(aim) : 8000;
        const corners: [number, number, number][] = [];
        for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) {
          dirFrom(ac.heading + sh.az + sx * fov.h * D2R / 2, sh.el + sy * fov.v * D2R / 2, this.v);
          corners.push([ax + this.v.x * R * UNIT_PER_M, ay + this.v.y * R * UNIT_PER_M, az + this.v.z * R * UNIT_PER_M]);
        }
        const c = pal.symHi;
        for (let i = 0; i < 4; i++) {
          const a = corners[i]!, b = corners[(i + 1) % 4]!;
          this.lines.seg(ax, ay, az, a[0], a[1], a[2], c.r, c.g, c.b, 0.1, c.r, c.g, c.b, 0.55, 1, 0, 0, 1);
          this.lines.seg(a[0], a[1], a[2], b[0], b[1], b[2], c.r, c.g, c.b, 0.85, c.r, c.g, c.b, 0.85, 1.5, 0, 0, 1);
        }
      }
      if (this.layers.gimbal) this.drawGimbal(ac);
    }
    if (this.geoSegN) {
      const G = this.geoSegs, c = pal.sym;
      for (let i = 0; i < this.geoSegN; i++) {
        const k = i * 7;
        this.lines.seg(G[k]!, G[k + 1]!, G[k + 2]!, G[k + 3]!, G[k + 4]!, G[k + 5]!, c.r, c.g, c.b, 0.8, c.r, c.g, c.b, 0.8, 1.5, G[k + 6]!);
      }
    }
    this.lines.commit();

    // Smoke and markers.
    this.symbols.reset();
    if (this.layers.smoke) {
      this.puffs = this.puffs.filter(p => t - p.t0 < p.life);
      const s = pal.smoke;
      for (const p of this.puffs) {
        const k = (t - p.t0) / p.life;
        if (k < 0) continue;
        this.symbols.put(p.x, p.y, p.z, Shape.puff, 3, s, p.a * (1 - k) * Math.min(1, k * 8 + 0.3), (p.s0 + (p.s1 - p.s0) * k) * UNIT_PER_M, (p.x * 997) % 1);
      }
    }
    for (const wp of w.agWeapons.values()) {
      if (!wp.alive || wp.type === 'gun25t') continue;
      this.symbols.put(wp.pos.x * UNIT_PER_M, wp.pos.y * UNIT_PER_M, wp.pos.z * UNIT_PER_M, Shape.glow, 10, pal.sun, 0.95);
    }
    this.symbols.commit();

    this.marks.reset();
    if (this.layers.markers) {
      const locked = sh?.lockedUnitId ?? null;
      for (const u of w.groundUnits.values()) {
        if (u.side === 'blue' && !this.layers.friendlies) continue;
        const x = u.pos.x * UNIT_PER_M, y = (u.pos.y + 14) * UNIT_PER_M, z = u.pos.z * UNIT_PER_M;
        if (u.alive) this.marks.put(x, y, z, Shape.diamond, 8, sideColor(pal, u.side), 0.85);
        else this.marks.put(x, y, z, Shape.cross, 7, pal.symDim, 0.7);
        if (u.id === locked) this.marks.put(x, y, z, Shape.brackets, 18, pal.symHi, 1);
      }
      if (sh?.on && sh.groundStab && sh.stabPoint && !locked) {
        const sp = sh.stabPoint;
        this.marks.put(sp.x * UNIT_PER_M, (sp.y + 5) * UNIT_PER_M, sp.z * UNIT_PER_M, Shape.cross, 12, pal.symHi, 0.9);
      }
    }
    const g = this.geometry;
    if (g?.ip) this.marks.put(g.ip.x * UNIT_PER_M, (w.groundHeight(g.ip.x, g.ip.z) + 20) * UNIT_PER_M, g.ip.z * UNIT_PER_M, Shape.triangle, 14, pal.sym, 0.95);
    if (g?.target) this.marks.put(g.target.x * UNIT_PER_M, (w.groundHeight(g.target.x, g.target.z) + 20) * UNIT_PER_M, g.target.z * UNIT_PER_M, Shape.cross, 14, pal.symHi, 0.95);
    this.marks.commit();

    this.markLayer.visible = this.layers.marks;
    if (this.layers.marks) this.markLayer.sync(w);

    this.focusClock += 1;
    if (this.focusClock % 15 === 0) { this.setFocusNow(); this.mattUnits(); }
  }

  private syncWeapon(wp: AgWeapon, t: number): void {
    const kind = AG_WEAPONS[wp.type].kind;
    const pal = this.stage.palette;
    if (kind === 'gun') {
      const k = 0.03;
      const x = wp.pos.x, y = wp.pos.y, z = wp.pos.z;
      this.lines.seg(x * UNIT_PER_M, y * UNIT_PER_M, z * UNIT_PER_M, (x - wp.vel.x * k) * UNIT_PER_M, (y - wp.vel.y * k) * UNIT_PER_M, (z - wp.vel.z * k) * UNIT_PER_M,
        pal.sun.r, pal.sun.g, pal.sun.b, 1, pal.caution.r, pal.caution.g, pal.caution.b, 0.2, 2, 0, 0, 1);
      return;
    }
    let it = this.wMeshes.get(wp.id);
    if (!it) {
      const geometry = this.geo[kind === 'bomb' ? 'bomb' : kind === 'rocket' ? 'rocket' : 'missile'];
      it = { mesh: new AgStoreVisual(wp.type as Exclude<AgWeaponId, 'gun25t'>, geometry, this.wMat, () => this.stage.requestRender()), lastPuff: -1 };
      this.wMeshes.set(wp.id, it);
      this.weapons.add(it.mesh);
    }
    it.mesh.position.copy(wp.pos);
    it.mesh.setVelocity(wp.vel);
    const motor = MOTOR_S[wp.type] ?? 0;
    const age = t - wp.launchedAt;
    if (motor > 0 && age < motor && t - it.lastPuff >= 0.05) {
      it.lastPuff = t;
      const thin = wp.type === 'vikhr' ? 0.45 : 0.6;
      this.puff(wp.pos.x, wp.pos.y, wp.pos.z, t, wp.type === 'vikhr' ? 7 : 4, 4, 22, thin);
    }
  }

  private puff(x: number, y: number, z: number, t0: number, life: number, s0: number, s1: number, a: number): void {
    if (this.puffs.length > 800) this.puffs.shift();
    this.puffs.push({ x: x * UNIT_PER_M, y: y * UNIT_PER_M, z: z * UNIT_PER_M, t0, life, s0, s1, a });
  }

  private drawGimbal(ac: Aircraft): void {
    const c = this.stage.palette.sym, R = 5000 * UNIT_PER_M;
    const ox = ac.pos.x * UNIT_PER_M, oy = ac.pos.y * UNIT_PER_M, oz = ac.pos.z * UNIT_PER_M;
    const at = (azDeg: number, elDeg: number): [number, number, number] => {
      dirFrom(ac.heading + azDeg * D2R, elDeg * D2R, this.v);
      return [ox + this.v.x * R, oy + this.v.y * R, oz + this.v.z * R];
    };
    const edge: [number, number, number][] = [];
    for (let a = -LOCK_GIMBAL.az; a <= LOCK_GIMBAL.az; a += 7) edge.push(at(a, LOCK_GIMBAL.up));
    for (let e = LOCK_GIMBAL.up; e >= LOCK_GIMBAL.down; e -= 10) edge.push(at(LOCK_GIMBAL.az, e));
    for (let a = LOCK_GIMBAL.az; a >= -LOCK_GIMBAL.az; a -= 7) edge.push(at(a, LOCK_GIMBAL.down));
    for (let e = LOCK_GIMBAL.down; e <= LOCK_GIMBAL.up; e += 10) edge.push(at(-LOCK_GIMBAL.az, e));
    for (let i = 0; i < edge.length - 1; i++) {
      const a = edge[i]!, b = edge[i + 1]!;
      this.lines.seg(a[0], a[1], a[2], b[0], b[1], b[2], c.r, c.g, c.b, 0.45, c.r, c.g, c.b, 0.45, 1, 6, 0, 0.5);
    }
    for (const [a, e] of [[-LOCK_GIMBAL.az, LOCK_GIMBAL.up], [LOCK_GIMBAL.az, LOCK_GIMBAL.up], [LOCK_GIMBAL.az, LOCK_GIMBAL.down], [-LOCK_GIMBAL.az, LOCK_GIMBAL.down]] as const) {
      const p = at(a, e);
      this.lines.seg(ox, oy, oz, p[0], p[1], p[2], c.r, c.g, c.b, 0.3, c.r, c.g, c.b, 0.1, 1, 0, 0, 1);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.offs) off();
    for (const w of this.wMeshes.values()) w.mesh.dispose();
    this.wMeshes.clear();
    this.units.dispose();
    this.shadows.dispose();
    this.terrain.dispose();
    this.props.dispose();
    for (const g of Object.values(this.geo)) g.dispose();
    this.wMat.dispose();
    this.lines.geometry.dispose(); this.lines.material.dispose();
    this.symbols.geometry.dispose(); this.symbols.material.dispose();
    this.marks.geometry.dispose(); this.marks.material.dispose();
    this.markLayer.dispose();
    this.root.removeFromParent();
    this.overlay.removeFromParent();
  }
}
