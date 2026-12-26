/**
 * CarrierMesh: the ship for the Case I trainer (issue #26), built from SHIPS / SHIP_HULL
 * (src/data/ships.ts) in ship-local metres. Origin at the ramp (stern on the centreline), at sea level;
 * x to starboard, y up, forward along −z (a ship heading of 0 = north). The page places it from
 * `FlightOpsState.ship` with `place(ship)`: position (ship.x, 0, ship.z), yaw −heading.
 *
 * What the pilot meets: the ship's shape (carrierShape.ts: hull, island, lifts, vehicles; parkedJets.ts), a worn
 * flight deck with sun shadows, the angled landing area with edge lines and a
 * dashed centreline, four wires (the target wire drawn in the ok token), the optical landing aid on the port
 * side (IFLOLS lens with the amber ball and green datum bars, or the Luna-3 colour light on the Kuznetsov,
 * both driven by `setBall`) and, on the Kuznetsov, the ski-jump bow (the sim's RAMP_M / RAMP_DEG curve). Behind the stern a
 * foam wake on the sea (`wakeStrip`) fades astern, so the ship reads as under way. Drawing values, not ship plans.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Shape, ShapeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { SHIPS, SHIP_HULL } from '../../data/ships';
import { BALL_CELLS, IFLOLS_RED_CELL } from '../../sim/flightOps/lso';
import type { BallState, ShipData, ShipId } from '../../sim/flightOps/types';
import type { Palette } from '../palette';
import { RAMP_M, STATION_C } from '../../sim/flightOps/launch';
import { skiJumpProfile } from './launchDeck';
import { patchHaze, W_NOISE, type AtmosphereUniforms } from '../atmosphere';
import { flattenAlongSun, shadowMaterial, takesShadows } from '../castShadow';
import { ORDER } from '../shared';
import { parkingSpots, shipShape, type ShipPart } from './carrierShape';
import { ParkedJets } from './parkedJets';

const D2R = Math.PI / 180;

/**
 * Ship wake (drawing values): length astern, half-width at the stern and at the far end (fractions of the beam),
 * peak opacity at the stern and the height above the sea (metres; lifted a little and polygon-offset so it
 * never fights the sea surface).
 */
export const WAKE = { lengthM: 1200, halfStart: 0.3, halfEnd: 0.8, alpha: 0.45, yM: 0.4, segments: 24 } as const;

/**
 * Wake cross-sections astern of the ramp, ship frame: `a` (negative, astern), half-width `hw` and opacity `alpha`,
 * from the stern (t = 0) to the far end. The foam widens and fades astern.
 */
export function wakeStrip(id: ShipId, n: number = WAKE.segments): { a: number; hw: number; alpha: number }[] {
  const beam = SHIP_HULL[id].beamM;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return {
      a: -t * WAKE.lengthM,
      hw: beam * (WAKE.halfStart + (WAKE.halfEnd - WAKE.halfStart) * Math.sqrt(t)),
      alpha: WAKE.alpha * (1 - t) ** 1.6,
    };
  });
}

/** Wake geometry, ship-local metres: a centre band and two edge ribbons, per-vertex RGBA (colour × fade). */
function wakeGeometry(id: ShipId, foam: Color): BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const rows = wakeStrip(id);
  // Across the wake: edge, the brighter churned centre, edge (alpha weights per column).
  const cols = [{ f: -1, w: 0 }, { f: -0.55, w: 0.55 }, { f: 0, w: 1 }, { f: 0.55, w: 0.55 }, { f: 1, w: 0 }];
  const vert = (r: typeof rows[number], k: typeof cols[number]) => {
    const p = shipLocal(r.a, k.f * r.hw);
    pos.push(p.x, WAKE.yM, p.z);
    col.push(foam.r, foam.g, foam.b, r.alpha * k.w);
  };
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let j = 0; j + 1 < cols.length; j++) {
      const a = rows[i]!, b = rows[i + 1]!, c0 = cols[j]!, c1 = cols[j + 1]!;
      vert(a, c0); vert(b, c0); vert(b, c1);
      vert(a, c0); vert(b, c1); vert(a, c1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4));
  g.computeBoundingSphere();
  return g;
}

/** Ship-local point (x starboard, z aft) of a ship-frame point (a forward of the ramp, c to starboard). */
export const shipLocal = (a: number, c: number) => ({ x: c, z: -a });

/** Ship-local point of a landing-frame point (u along the angled axis from the ramp, v right of it). */
export function landingLocal(u: number, v: number, angledDeg: number): { x: number; z: number } {
  const t = angledDeg * D2R;
  // Landing axis is angledDeg to port of the ship heading: forward (a, c) = (cos t, −sin t), right = (sin t, cos t).
  const a = u * Math.cos(t) + v * Math.sin(t);
  const c = -u * Math.sin(t) + v * Math.cos(t);
  return shipLocal(a, c);
}

/** Landing-frame (u, v) of a ship-frame point (a, c). */
export function shipToLanding(a: number, c: number, angledDeg: number): { u: number; v: number } {
  const t = angledDeg * D2R;
  return { u: a * Math.cos(t) - c * Math.sin(t), v: a * Math.sin(t) + c * Math.cos(t) };
}

/**
 * Flight-deck outline, ship frame (a forward, c starboard, metres), counter-clockwise seen from above
 * starting at the stern, port side. The port sponson is wide enough for the whole landing area.
 */
export function deckOutline(id: ShipId): [number, number][] {
  const { lengthM: L, beamM } = SHIP_HULL[id];
  const b = beamM / 2;
  const ship = SHIPS[id];
  // The landing area's far port corner, plus a margin: the port edge must contain it.
  const far = landingCorner(ship, ship.landingAreaLengthM, -ship.landingAreaWidthM / 2);
  const portW = Math.max(b * 1.05, -far.c + 6);
  const farA = Math.min(L * 0.9, far.a + 10);
  if (id === 'kuznetsov') {
    return [[0, -b * 0.55], [0, b * 0.55], [L * 0.2, b], [L * 0.75, b * 0.95], [L * 0.9, b * 0.5], [L, b * 0.4],
      [L, -b * 0.6], [L * 0.9, -b * 0.65], [farA, -portW], [L * 0.2, -portW * 0.9], [L * 0.04, -b * 0.7]];
  }
  return [[0, -b * 0.5], [0, b * 0.55], [L * 0.2, b], [L * 0.82, b], [L * 0.96, b * 0.55], [L, b * 0.2],
    [L, -b * 0.2], [L * 0.95, -b * 0.5], [farA, -portW], [L * 0.3, -portW * 0.95], [L * 0.05, -b * 0.62]];
}

function landingCorner(ship: ShipData, u: number, v: number): { a: number; c: number } {
  const t = ship.angledDeckDeg.value * D2R;
  return { a: u * Math.cos(t) + v * Math.sin(t), c: -u * Math.sin(t) + v * Math.cos(t) };
}

/** A painted strip on the deck: landing-frame centre line from (u0, v0) to (u1, v1), `w` metres wide. */
export interface DeckStrip { u0: number; v0: number; u1: number; v1: number; w: number; kind: 'edge' | 'centre' | 'wire' | 'target' | 'ramp' }

/** Paint for the landing area in the landing frame: edges, dashed centreline, ramp line, the wires. */
export function landingPaint(ship: ShipData, targetWire: number): DeckStrip[] {
  const L = ship.landingAreaLengthM, hw = ship.landingAreaWidthM / 2;
  const out: DeckStrip[] = [
    { u0: 0, v0: -hw, u1: L, v1: -hw, w: 0.6, kind: 'edge' },
    { u0: 0, v0: hw, u1: L, v1: hw, w: 0.6, kind: 'edge' },
    { u0: 0.5, v0: -hw, u1: 0.5, v1: hw, w: 1, kind: 'ramp' },
  ];
  for (let u = 4; u + 6 < L; u += 12) out.push({ u0: u, v0: 0, u1: u + 6, v1: 0, w: 0.45, kind: 'centre' });
  const s0 = ship.firstWireFromRampM.value, ds = ship.wireSpacingM.value;
  for (let i = 1; i <= ship.wires.value; i++) {
    const u = s0 + (i - 1) * ds;
    out.push({ u0: u, v0: -hw * 0.8, u1: u, v1: hw * 0.8, w: 0.35, kind: i === targetWire ? 'target' : 'wire' });
  }
  return out;
}

/** Flat strip quads (ship-local, at height y) as one geometry with up normals. */
function stripGeometry(strips: readonly DeckStrip[], angledDeg: number, y: number): BufferGeometry {
  const pos: number[] = [];
  for (const s of strips) {
    const du = s.u1 - s.u0, dv = s.v1 - s.v0, len = Math.hypot(du, dv) || 1;
    const nu = (-dv / len) * s.w / 2, nv = (du / len) * s.w / 2;
    const p = [[s.u0 - nu, s.v0 - nv], [s.u1 - nu, s.v1 - nv], [s.u1 + nu, s.v1 + nv], [s.u0 + nu, s.v0 + nv]]
      .map(([u, v]) => landingLocal(u!, v!, angledDeg));
    for (const i of [0, 1, 2, 0, 2, 3]) pos.push(p[i]!.x, y, p[i]!.z);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  const n = new Float32Array(pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new BufferAttribute(n, 3));
  g.computeBoundingSphere();
  return g;
}

/** Iflols lens cell for the ball: clamps to the lens; `red` at or below the red low cells. */
export function lensCell(ball: BallState | null): { cell: number; red: boolean } | null {
  if (!ball) return null;
  const cell = Math.max(-BALL_CELLS, Math.min(BALL_CELLS, Math.round(ball.cell)));
  return { cell, red: cell <= IFLOLS_RED_CELL };
}

/** The triangles that stand clear of the deck (they cast shadows on it), or null. */
function aboveDeck(g: BufferGeometry, deckY: number): BufferGeometry | null {
  const p = g.getAttribute('position').array, out: number[] = [];
  for (let i = 0; i < p.length; i += 9) {
    if (Math.min(p[i + 1]!, p[i + 4]!, p[i + 7]!) >= deckY - 0.01 && Math.max(p[i + 1]!, p[i + 4]!, p[i + 7]!) > deckY + 0.3) for (let k = 0; k < 9; k++) out.push(p[i + k]!);
  }
  return out.length ? new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(out), 3)) : null;
}

export interface CarrierOptions {
  /** The Stage's world uniforms: the ship fades into the haze like the sea around it. */
  atmosphere?: AtmosphereUniforms;
  /** Direction toward the sun (`stage.env.sunDirection`): turns the deck shadows on. */
  sun?: Vector3;
  /** A parked jet's model arrived. */
  onReady?: () => void;
}
const _sun = new Vector3(), _up = new Vector3(0, 1, 0);

/** Worn non-skid: stained plates, tyre streaks down the angled landing area and dark smears around the wires. */
function patchDeck(m: MeshStandardMaterial, angledDeg: number, atmosphere?: AtmosphereUniforms): void {
  if (atmosphere) patchHaze(m, atmosphere, 'deck');
  const inner = m.onBeforeCompile, t = angledDeg * D2R;
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer);
    shader.uniforms.uAngled = { value: new Vector2(Math.cos(t), Math.sin(t)) };
    shader.vertexShader = 'varying vec2 vShip;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShip = vec2(-position.z, position.x);');
    shader.fragmentShader = `uniform vec2 uAngled;\nvarying vec2 vShip;\n${W_NOISE}\n` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  // Ship frame (forward, starboard) and landing frame (along, right).
  vec2 dLand = vec2(vShip.x * uAngled.x - vShip.y * uAngled.y, vShip.x * uAngled.y + vShip.y * uAngled.x);
  float dStain = wFbm3(vShip * 0.045) * 0.5 + wFbm3(vShip * 0.31 + 7.0) * 0.35 + wNoise(vShip * 3.0) * 0.15;
  vec2 dPlate = abs(fract(vShip / vec2(12.0, 7.5)) - 0.5) * vec2(12.0, 7.5);
  vec2 dW = fwidth(vShip) + 0.02;
  float dSeam = max(1.0 - smoothstep(0.04, 0.04 + dW.x * 1.5, 6.0 - dPlate.x), 1.0 - smoothstep(0.04, 0.04 + dW.y * 1.5, 3.75 - dPlate.y)) / (1.0 + 6.0 * max(dW.x, dW.y));
  float dTyre = 0.0;
  for (int i = -1; i <= 1; i++) dTyre += exp(-pow((dLand.y - float(i) * 2.9 + (wNoise(vec2(dLand.x * 0.03, float(i) * 5.0)) - 0.5) * 1.6) / 0.85, 2.0));
  dTyre *= smoothstep(20.0, 55.0, dLand.x) * (1.0 - smoothstep(110.0, 200.0, dLand.x)) * (0.5 + 0.5 * wNoise(vec2(dLand.x * 0.12, dLand.y * 1.7)));
  diffuseColor.rgb *= (0.72 + 0.62 * dStain) * (1.0 - 0.3 * clamp(dSeam, 0.0, 1.0)) * (1.0 - 0.45 * clamp(dTyre, 0.0, 1.0));
}`);
  };
  m.customProgramCacheKey = () => 'ship-deck-v1:' + (atmosphere ? 1 : 0);
}

export class CarrierMesh extends Group {
  readonly shipId: ShipId;
  readonly ship: ShipData;
  private readonly geoms: BufferGeometry[] = [];
  private readonly mats: Material[] = [];
  private readonly ball: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly lights: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  private readonly palette: Palette;
  private readonly cellH = 0.45;
  private readonly lensY: number;

  /** Triangles of the ship's own shape (without parked jets), for the budget test. */
  readonly triangles: number;
  readonly parked: ParkedJets;
  /** Flattened shadow copies, in the ship's frame. Hide them in passes without a stencil buffer (the see-through HUD). */
  readonly deckShadows = new Group();
  private readonly sun: Vector3 | null;

  constructor(palette: Palette, id: ShipId, targetWire = 3, opts: CarrierOptions = {}) {
    super();
    this.name = `flightOps:carrier:${id}`;
    this.shipId = id;
    this.ship = SHIPS[id];
    this.palette = palette;
    this.sun = opts.sun?.clone() ?? null;
    this.deckShadows.visible = !!this.sun;
    const ship = this.ship;
    const { lengthM: L } = SHIP_HULL[id];
    const H = ship.deckHeightM;
    const ang = ship.angledDeckDeg.value;

    // The ship itself: hull, island, lifts, vehicles (carrierShape.ts), one mesh per colour, plus the deck plate.
    const outline = deckOutline(id);
    const grey = palette.smoke.clone().lerp(palette.dark, 0.42);
    const colours: Record<ShipPart, Color> = {
      hull: grey, boot: palette.dark.clone(), edge: grey.clone().lerp(palette.dark, 0.35), house: palette.smoke.clone().lerp(palette.dark, 0.32),
      dark: palette.dark.clone().lerp(palette.smoke, 0.08), glass: palette.canopy.clone(), white: palette.missile.clone().multiplyScalar(0.88),
      yellow: palette.caution.clone().lerp(palette.dark, 0.12), red: palette.warning.clone().lerp(palette.dark, 0.25), lift: palette.dark.clone().lerp(palette.smoke, 0.11),
    };
    const lit = (m: MeshStandardMaterial) => { if (opts.atmosphere) patchHaze(m, opts.atmosphere, 'ship'); return this.mat(m); };
    const solid = shipShape(id, outline);
    this.triangles = solid.triangles;
    const casting: BufferGeometry[] = [];
    for (const [k, g] of solid.build()) {
      this.geoms.push(g);
      const m = new Mesh(g, takesShadows(lit(new MeshStandardMaterial({ color: colours[k], roughness: k === 'glass' ? 0.25 : 0.82, metalness: k === 'glass' ? 0.4 : 0.05, side: DoubleSide })), 'deck'));
      m.name = 'flightOps:ship:' + k;
      this.add(m);
      const cast = aboveDeck(g, H);
      if (cast) { this.geoms.push(cast); casting.push(cast); }
    }
    const shape = new Shape();
    outline.forEach(([a, c], i) => (i ? shape.lineTo(c, a) : shape.moveTo(c, a)));
    shape.closePath();
    const deckGeo = new ShapeGeometry(shape);
    deckGeo.rotateX(-Math.PI / 2).translate(0, H, 0);   // shape (c, a) → (x = c, z = −a)
    this.geoms.push(deckGeo);
    const deckMat = takesShadows(this.mat(new MeshStandardMaterial({ color: palette.dark.clone().lerp(palette.smoke, 0.2), roughness: 0.95, metalness: 0, side: DoubleSide })), 'deck');
    patchDeck(deckMat, ang, opts.atmosphere);
    this.add(new Mesh(deckGeo, deckMat));

    // Sun shadows on the deck: island, masts, vehicles and parked jets pressed flat along the sun (place() turns them).
    const shadowMat = this.mat(shadowMaterial(palette.soot.clone(), 'deck'));
    this.deckShadows.name = 'flightOps:deckShadows';
    this.deckShadows.matrixAutoUpdate = false;
    for (const g of casting) {
      const m = new Mesh(g, shadowMat);
      m.renderOrder = ORDER.shadows; m.frustumCulled = false;
      this.deckShadows.add(m);
    }
    this.add(this.deckShadows);
    this.parked = new ParkedJets(id === 'cvn' ? 'fa18c' : 'su33', parkingSpots(id), palette, shadowMat, opts.onReady);
    this.add(this.parked);
    this.deckShadows.add(this.parked.shadows);

    // Wake astern: sea colour pulled toward the light missile token, fading with distance. No depth write.
    const wakeGeo = wakeGeometry(id, palette.sea.clone().lerp(palette.missile, 0.75));
    this.geoms.push(wakeGeo);
    const wake = new Mesh(wakeGeo, this.mat(new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })));
    wake.name = 'flightOps:wake';
    wake.renderOrder = -1;
    this.add(wake);

    // Paint on the landing area.
    const strips = landingPaint(ship, targetWire);
    const paintMats: Record<DeckStrip['kind'], Color> = {
      edge: palette.caution, centre: palette.missile, ramp: palette.missile, wire: palette.smoke, target: palette.ok,
    };
    for (const kind of ['edge', 'centre', 'ramp', 'wire', 'target'] as const) {
      const g = stripGeometry(strips.filter(s => s.kind === kind), ang, H + 0.12);
      this.geoms.push(g);
      this.add(new Mesh(g, this.mat(new MeshBasicMaterial({ color: paintMats[kind].clone(), side: DoubleSide, toneMapped: false }))));
    }

    // Kuznetsov ski-jump: the sim's ramp (RAMP_M long, RAMP_DEG at the lip) over the bow, wide enough for
    // every launch position (STATION_C) and a margin.
    if (id === 'kuznetsov') {
      const rampMat = lit(new MeshStandardMaterial({ color: palette.dark.clone().lerp(palette.smoke, 0.24), roughness: 0.95, side: DoubleSide }));
      const a0 = L - RAMP_M;
      const cs = Object.values(STATION_C.kuznetsov);
      const c0 = Math.min(...cs) - 6, w = Math.max(...cs) + 5 - c0;
      const prof = new Shape();
      prof.moveTo(a0, 0);
      for (const p of skiJumpProfile(10).slice(1)) prof.lineTo(a0 + p.a, p.h);
      prof.lineTo(L, 0);
      prof.closePath();
      const sj = new ExtrudeGeometry(prof, { depth: w, bevelEnabled: false, steps: 1 });
      sj.rotateY(Math.PI / 2);        // shape (a, h), depth w → (x = w, y = h, z = −a)
      sj.translate(c0, H, 0);
      this.geoms.push(sj);
      this.add(new Mesh(sj, [rampMat, rampMat]));
    }

    // Optical landing aid on the port side, abeam the wires, facing aft.
    const aimU = ship.firstWireFromRampM.value + (Math.min(3, ship.wires.value) - 1) * ship.wireSpacingM.value;
    const p = landingLocal(aimU + 15, -ship.landingAreaWidthM / 2 - 10, ang);
    const aid = new Group();
    aid.name = 'flightOps:landingAid';
    aid.position.set(p.x, H, p.z);
    aid.rotation.y = ang * D2R;       // face down the landing axis
    this.add(aid);
    this.lensY = 3;
    const panelGeo = new BoxGeometry(3.2, 5.8, 0.4);
    this.geoms.push(panelGeo);
    const panel = new Mesh(panelGeo, this.mat(new MeshBasicMaterial({ color: palette.screen.clone(), toneMapped: false })));
    panel.position.set(0, this.lensY, 0);
    aid.add(panel);
    const lamp = (w: number, hgt: number, color: Color, x: number, y: number) => {
      const g = new BoxGeometry(w, hgt, 0.2);
      this.geoms.push(g);
      const m = new Mesh(g, this.mat(new MeshBasicMaterial({ color: color.clone(), toneMapped: false })));
      m.position.set(x, y, 0.25);
      aid.add(m);
      return m;
    };
    if (ship.lights === 'iflols') {
      // Green datum bars either side of the lens centre; the amber ball moves on the lens.
      lamp(2.4, 0.25, palette.ok, -3.2, this.lensY);
      lamp(2.4, 0.25, palette.ok, 3.2, this.lensY);
      this.ball = lamp(0.9, this.cellH * 0.9, palette.caution, 0, this.lensY);
      // Waveoff (red, either side of the lens) and cut (green, above) lights: dark until lit.
      this.lights.push(lamp(0.5, 1.6, palette.warning, -1.9, this.lensY + 1.6), lamp(0.5, 1.6, palette.warning, 1.9, this.lensY + 1.6));
      this.lights.push(lamp(2.2, 0.3, palette.ok, 0, this.lensY + 3.1));
    } else {
      // Luna-3: one colour light (green on the glide slope, yellow high, red low).
      this.ball = lamp(1.6, 1.6, palette.ok, 0, this.lensY);
    }
    this.ball.visible = false;
    for (const l of this.lights) l.visible = false;
  }

  private mat<T extends Material>(m: T): T { this.mats.push(m); return m; }

  /** Place the ship from the sim: ramp at (x, z) metres, heading radians clockwise from north. */
  place(ship: { x: number; z: number; heading: number }): void {
    this.position.set(ship.x, 0, ship.z);
    this.rotation.set(0, -ship.heading, 0);
    if (this.sun) {
      flattenAlongSun(_sun.copy(this.sun).applyAxisAngle(_up, ship.heading), this.ship.deckHeightM, 0.2, this.deckShadows.matrix);
      this.deckShadows.matrixWorldNeedsUpdate = true;
    }
  }

  /** Drive the landing aid from `FlightOpsState.lso.ball` (null: ball off the lens). */
  setBall(ball: BallState | null): void {
    const p = this.palette;
    if (this.ship.lights === 'luna3') {
      this.ball.visible = !!ball;
      if (ball) this.ball.material.color.copy(ball.luna === 'red' ? p.warning : ball.luna === 'yellow' ? p.caution : p.ok);
      return;
    }
    const lc = lensCell(ball);
    this.ball.visible = !!lc;
    if (lc) {
      this.ball.position.y = this.lensY + lc.cell * this.cellH;
      this.ball.material.color.copy(lc.red ? p.warning : p.caution);
    }
    this.lights[0]!.visible = this.lights[1]!.visible = !!ball?.waveoffLights;
    this.lights[2]!.visible = !!ball?.cutLights;
  }

  override dispose(): void {
    this.parked.dispose();
    for (const g of this.geoms) g.dispose();
    for (const m of this.mats) m.dispose();
    this.removeFromParent();
  }
}
