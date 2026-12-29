/**
 * FlightOpsScene: the airfield pattern and approach view. Owns a runway, the approach overlay, the jet
 * and a small camera controller on a page's Stage.
 *
 * Render scale: the global 1 unit = 1 km is kept (the Environment sky, ground and haze are built for
 * it). Runway and overlay live in `root`, a Group scaled by 0.001, so they are authored in runway-frame
 * metres. The jet is true size in the chase and cockpit views; in the side and tower views it gets a
 * Tacview-style screen-size floor (`boostPx`) so a 15 m jet stays readable next to a 7 km corridor.
 * The Stage camera near plane is lowered to 0.5 m for the cockpit view and restored on dispose; the far
 * plane (2000 km) and the Environment haze (130 km) already cover an RTB start 40 km out at 4000 m.
 */
import { CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3, type MeshBasicMaterial } from 'three';
import { FLIGHT_OPS } from '../../data/flightOps';
import { basketRest, boomPoint } from '../../sim/flightOps/aar';
import { SHIPS, SHIP_HULL } from '../../data/ships';
import { ORDER } from '../shared';
import { aimPointU, landingHeading, shipFrame } from '../../sim/flightOps/carrier';
import { LineBatch } from '../lines';
import { flattenAlongSun, shadowMaterial } from '../castShadow';
import { Note } from '../tags';
import type { FlightOpsJetId, FlightOpsState, ShipId, TankerFrameVec, TankerId } from '../../sim/flightOps/types';
import { JetMesh, NOMINAL_JET_M } from '../jets';
import { burst, effectsFor, Kind } from '../effects';
import { BurnerFlames } from '../burner';
import type { VisualSide } from '../palette';
import { FramePriority, type Stage } from '../stage';
import { boostedScale, headingQuaternion, orientationQuaternion, UNIT_PER_M } from '../units';
import { ApproachOverlay, type ApproachGeometryOptions } from './approach';
import { CarrierMesh, deckOutline } from './carrier';
import { deckEdges } from './carrierShape';
import { LaunchDeck } from './launchDeck';
import { RunwayMesh } from './runway';
import { Airfield } from './airfield';
import { PARKED_DETAIL_M } from './parkedJets';
import { TankerMesh } from './tanker';

/**
 * 'lso' is the LSO platform view on a carrier start; without a ship it falls back to 'tower' (and 'tower' to 'lso'
 * with one). 'deck' is the shooter's view on a launch start (beside the jet on the deck); without a launch it falls
 * back to 'chase'. 'wing' and 'receiver' are the refuelling views (#28): beside the tanker looking at the receiver,
 * and behind the receiver looking at the basket or the boom; without a tanker they fall back to 'chase'.
 */
export type FlightOpsCamera = 'chase' | 'side' | 'tower' | 'lso' | 'cockpit' | 'deck' | 'wing' | 'receiver';

/**
 * Refuelling camera eye points, tanker frame metres (display choices). Wing: under the wing, outboard of and behind the
 * hose pod (drogue, offsets from the pod) or beside the rear fuselage (boom), looking aft at the receiver. Receiver: `aft` behind the receiver's tail and `up` above its
 * reference, in line with the probe tip or receptacle, looking at the basket or the boom nozzle.
 */
export const WING_EYE = { drogue: { aft: 3, right: -5, up: -1.5 }, boom: { aft: 6, right: -9, up: 2.5 } } as const;
export const RECEIVER_EYE = { aft: 14, up: 4.5 } as const;
/** Probe rod drawn on the receiver (model metres): length and radius. Drawing values. */
const PROBE_LEN_M = 2.4;

/** LSO platform eye point, landing frame (u from the ramp, v right of the axis, h above the deck), metres. Display choice. */
export const LSO_EYE = { u: 18, v: -24, h: 3 } as const;
/** Carrier approach corridor length, metres (1.5 nm). */
export const CARRIER_CORRIDOR_M = 1.5 * 1852;
/** LSO view: sky height framed around the jet (m) and the narrowest field of view (deg). Display choices. */
const LSO_FRAME_M = 90;
const LSO_FOV_MIN = 6;
/** Deck (shooter) view: eye ahead of and beside the held jet, ship frame metres; framed sky around the jet (m). Display choices. */
export const DECK_EYE = { ahead: 8, beside: 26, h: 3 } as const;
const DECK_FRAME_M = 45;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const _aim = new Vector3();

export interface FlightOpsSceneOptions extends ApproachGeometryOptions {
  camera?: FlightOpsCamera;
  side?: VisualSide;
  /** Minimum on-screen jet length (px) in the side and tower views. Default 56. */
  boostPx?: number;
}

const _q = new Quaternion();
const _flat = new Matrix4();
const _hp = new Vector3();
const _v = new Vector3();
const _w = new Vector3();
const _t = new Vector3();
const _f = new Vector3();
const _a = new Vector3();
const _b = new Vector3();

/** Nav marker size (m): pillar height and ground ring radius. Display choices. */
const NAV_PILLAR_M = 1200;
const NAV_RING_M = 180;

export class FlightOpsScene {
  readonly stage: Stage;
  /** Runway-frame metres (scale 0.001). Add page-specific objects here. */
  readonly root = new Group();
  readonly runway: RunwayMesh;
  /** Buildings, taxiway, parked jets and trees round the runway (child of `runway`: shown and hidden with it). */
  readonly airfield: Airfield;
  readonly overlay: ApproachOverlay;
  jet: JetMesh;
  private mode: FlightOpsCamera;
  private side: VisualSide;
  private boostPx: number;
  private state: FlightOpsState | null = null;
  private snap = true;
  private readonly camPos = new Vector3();
  private readonly camLook = new Vector3();
  private readonly baseFov: number;
  private readonly oldNear: number;
  private readonly offFrame: () => void;
  private disposed = false;
  private readonly nav: LineBatch;
  private readonly navAnchor = new Group();
  private readonly navNote: Note;
  /** The ship on a carrier start (null on the airfield). */
  carrier: CarrierMesh | null = null;
  /** Landing-frame group carrying the overlay: identity on the airfield, at the ramp on the angled deck at sea. */
  readonly landing = new Group();
  /** Catapult or ski-jump furniture on a launch start (child of `carrier`). */
  launchDeck: LaunchDeck | null = null;
  /** Ship-frame spot where the jet was held for the launch (the deck camera and the side view key on it). */
  private hold: { a: number; c: number } | null = null;
  private readonly runwayApproach: ApproachGeometryOptions;
  /** The tanker on a refuelling start (null otherwise). */
  tanker: TankerMesh | null = null;
  private probe: Mesh | null = null;
  private probeMat: MeshStandardMaterial | null = null;
  private readonly tipMark = new Object3D();
  /** Afterburner flames, on `jet` while `state.afterburner`. */
  private readonly flames: BurnerFlames;
  /** The jet once more, pressed flat along the sun: its shadow on the runway, the deck or the sea (true-size views only). */
  private shadowJet: JetMesh;
  private readonly shadowMats: Record<'ground' | 'deck', MeshBasicMaterial>;
  private shadowOn: 'ground' | 'deck' = 'ground';
  private shadowSet = false;

  constructor(stage: Stage, aircraft: FlightOpsJetId, opts: FlightOpsSceneOptions = {}) {
    this.stage = stage;
    this.mode = opts.camera ?? 'chase';
    this.side = opts.side ?? 'neutral'; // one jet in the sky: it wears its own paint
    this.boostPx = opts.boostPx ?? 56;
    stage.env?.setSurface('land');
    stage.env?.setGrid(false);
    // Fair-weather cumulus above the pattern, sparse and with a light shadow so the runway paint stays clear.
    stage.env?.setClouds({ altitudeM: 2600, coverage: 0.24, shadow: 0.3 });
    this.baseFov = stage.camera.fov;
    this.oldNear = stage.camera.near;
    stage.camera.near = 0.0005;
    stage.camera.updateProjectionMatrix();

    this.root.name = 'flightOps';
    this.root.scale.setScalar(UNIT_PER_M);
    this.runway = new RunwayMesh(stage.palette, { aimPointM: opts.aimPointM, atmosphere: stage.env?.atmosphere });
    this.overlay = new ApproachOverlay(stage.shared, stage.palette, opts);
    this.airfield = new Airfield(stage.palette, {
      lengthM: this.runway.lengthM, widthM: this.runway.widthM, atmosphere: stage.env?.atmosphere, sun: stage.env?.sunDirection,
      parked: aircraft, onReady: () => stage.requestRender(),
    });
    this.runway.add(this.airfield);
    this.shadowMats = { ground: shadowMaterial(stage.palette.soot.clone()), deck: shadowMaterial(stage.palette.soot.clone(), 'deck') };
    this.root.add(this.runway, this.landing);
    this.landing.name = 'flightOps:landingFrame';
    this.landing.add(this.overlay);
    this.runwayApproach = { ...opts, glideDeg: this.overlay.glideDeg, aimPointM: this.overlay.aimPointM, lengthM: opts.lengthM ?? 4 * 1852 };
    this.jet = new JetMesh(aircraft, this.side, stage.palette, { onReady: () => stage.requestRender() });
    this.flames = new BurnerFlames(effectsFor(stage));
    this.jet.add(this.flames);
    this.shadowJet = this.makeShadowJet(aircraft);
    stage.scene.add(this.root, this.jet);
    this.nav = new LineBatch(stage.shared, { capacity: 64 });
    this.nav.visible = false;
    this.root.add(this.nav);
    this.navAnchor.name = 'flightOps:navLabel';
    this.navNote = new Note(this.navAnchor, 'r3-above r3-center', undefined, true);
    this.navNote.visible = false;
    stage.labels.add(this.navAnchor);
    this.offFrame = stage.onFrame(dt => this.frame(dt), { priority: FramePriority.camera, always: true });
  }

  get camera(): FlightOpsCamera { return this.mode; }

  /**
   * Carrier start (#26): show the ship on the sea and hide the runway; the approach overlay moves into the
   * landing frame (origin at the ramp at deck height, −z along the angled deck, glide path to the hook aim
   * point) and follows the ship. Pass trail and gate points in that frame: x = v (right of the axis),
   * y = height above the deck, z = −u. `null` goes back to the airfield.
   */
  setCarrier(id: ShipId | null): void {
    if ((this.carrier?.shipId ?? null) === id) return;
    this.launchDeck?.dispose();
    this.launchDeck = null;
    this.hold = null;
    this.carrier?.dispose();
    this.carrier = null;
    this.overlay.clearTrail();
    if (id) {
      const env = this.stage.env;
      this.carrier = new CarrierMesh(this.stage.palette, id, undefined, { atmosphere: env?.atmosphere, sun: env?.sunDirection, onReady: () => this.stage.requestRender() });
      this.launchDeck = new LaunchDeck(this.stage.palette, id);
      this.carrier.add(this.launchDeck);
      this.root.add(this.carrier);
      const ship = SHIPS[id];
      this.overlay.setGeometry({ glideDeg: ship.glideDeg.value, aimPointM: aimPointU(ship), lengthM: CARRIER_CORRIDOR_M, minHalfM: 3 });
      this.stage.env?.setSurface('sea');
    } else {
      this.landing.position.set(0, 0, 0);
      this.landing.rotation.set(0, 0, 0);
      this.overlay.setGeometry({ ...this.runwayApproach, minHalfM: this.runwayApproach.minHalfM ?? 6 });
      this.stage.env?.setSurface('land');
    }
    this.runway.visible = !id;
    this.snap = true;
    this.stage.requestRender();
  }

  /**
   * Refuelling start (#28): add the tanker to `root` (world metres), hide the runway and the approach overlay.
   * `update(state)` then places it from `state.aar` and draws the receiver's probe. `null` removes it.
   */
  setTanker(id: TankerId | null): void {
    if ((this.tanker?.tankerId ?? null) === id) return;
    this.tanker?.dispose();
    this.tanker = null;
    if (id) {
      this.tanker = new TankerMesh(this.stage.shared, this.stage.palette, id, { onReady: () => this.stage.requestRender() });
      this.root.add(this.tanker);
    }
    this.runway.visible = !id && !this.carrier;
    this.landing.visible = !id;
    this.snap = true;
    this.stage.requestRender();
  }

  setCamera(mode: FlightOpsCamera): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.snap = true;
    this.stage.requestRender();
  }

  /** Swap the jet type (keeps the camera and overlay). */
  setAircraft(id: FlightOpsJetId): void {
    if (id === this.jet.aircraft) return;
    this.jet.dispose();
    this.jet = new JetMesh(id, this.side, this.stage.palette, { onReady: () => this.stage.requestRender() });
    this.shadowJet.dispose();
    this.shadowJet = this.makeShadowJet(id);
    this.flames.nozzles = [];
    this.jet.add(this.flames);
    this.stage.scene.add(this.jet);
    if (this.state) this.update(this.state);
  }

  /** Glide angle, aim point and corridor tolerances (moves the runway aim blocks too). */
  setApproach(opts: ApproachGeometryOptions): void {
    Object.assign(this.runwayApproach, opts);
    if (this.carrier) return;
    this.overlay.setGeometry(opts);
    if (opts.aimPointM !== undefined) this.runway.setAimPoint(opts.aimPointM);
    this.stage.requestRender();
  }

  /**
   * Steer-point marker (runway-frame metres, on the ground): a ground ring, a tall pillar readable from
   * 40 km, and an optional label at its top. `null` hides it.
   */
  setNavTarget(pos: { x: number; z: number } | null, label?: string): void {
    const L = this.nav;
    L.reset();
    if (!pos) {
      L.commit();
      L.visible = false;
      this.navNote.visible = false;
      this.stage.requestRender();
      return;
    }
    const p = this.stage.palette;
    const c = p.symHi;
    const ring: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ring.push({ x: pos.x + Math.cos(a) * NAV_RING_M, y: 2, z: pos.z + Math.sin(a) * NAV_RING_M });
    }
    L.polyline(ring, { color: c, alpha: 0.9, width: 2 }, true);
    L.line({ x: pos.x, y: 0, z: pos.z }, { x: pos.x, y: NAV_PILLAR_M, z: pos.z }, { color: c, alpha: 0.95, colorB: c, alphaB: 0.25, width: 2.5 });
    L.line({ x: pos.x - NAV_RING_M, y: 2, z: pos.z }, { x: pos.x + NAV_RING_M, y: 2, z: pos.z }, { color: c, alpha: 0.6, width: 1.2 });
    L.line({ x: pos.x, y: 2, z: pos.z - NAV_RING_M }, { x: pos.x, y: 2, z: pos.z + NAV_RING_M }, { color: c, alpha: 0.6, width: 1.2 });
    L.commit();
    L.visible = true;
    this.navAnchor.position.set(pos.x * UNIT_PER_M, NAV_PILLAR_M * UNIT_PER_M, pos.z * UNIT_PER_M);
    this.navNote.set(label ?? '');
    this.navNote.visible = !!label;
    this.stage.requestRender();
  }

  /**
   * Place the jet from the sim state. `pos.y` is the wheel height above the runway (0 = on the runway
   * with the gear down); the model origin sits `groundClearanceM` above it along the jet's up axis.
   */
  update(state: FlightOpsState): void {
    this.state = state;
    if (state.aircraft !== this.jet.aircraft) this.setAircraft(state.aircraft);
    // The tailhook is a JetMesh part (carrier jets): down by `hookPos` once the state has a hook.
    this.jet.setConfig({ gear: state.gearPos, flaps: state.flapPos, speedbrake: state.speedbrakePos, hook: state.hookPos ?? 0 });
    this.jet.quaternion.copy(orientationQuaternion(state.heading, state.pitch, state.bank, _q));
    if (state.ship && this.carrier) {
      this.carrier.place(state.ship);
      this.carrier.setBall(state.lso?.ball ?? null);
      this.landing.position.set(state.ship.x, this.carrier.ship.deckHeightM, state.ship.z);
      this.landing.rotation.set(0, -landingHeading(state), 0);
      const L = state.launch;
      const f = L ? shipFrame(state) : null;
      if (L && f && (L.stage === 'hold' || L.stage === 'shot' || !this.hold)) this.hold = { a: f.a, c: f.c };
      if (!L) this.hold = null;
      this.launchDeck?.update(L, f, this.jet.lengthM, state.t);
    }
    this.placeJet(this.jet.scale.x || UNIT_PER_M);
    this.updateAar(state);
    this.stage.requestRender();
  }

  /**
   * Refuelling: a probe rod on probe jets (out by `aar.probePos`), the probe tip or receptacle marker at the data's
   * contact point, and the tanker driven from the state with the basket or boom on the drawn tip while connected.
   */
  private updateAar(state: FlightOpsState): void {
    const a = state.aar, T = this.tanker;
    const r = FLIGHT_OPS[state.aircraft].aar;
    if (!a || !T || !r) { if (this.probe) this.probe.visible = false; return; }
    const c = r.contactPointM.value;
    if (this.tipMark.parent !== this.jet) this.jet.add(this.tipMark);
    this.tipMark.position.set(c.right, c.up, -c.fwd);
    if (r.kind === 'probe') {
      if (!this.probe || this.probe.parent !== this.jet) {
        this.probe?.geometry.dispose();
        this.probeMat ??= new MeshStandardMaterial({ color: this.stage.palette.dark.clone().lerp(this.stage.palette.smoke, 0.4), roughness: 0.6, metalness: 0.3 });
        const g = new CylinderGeometry(0.06, 0.08, 1, 8).rotateX(Math.PI / 2).translate(0, 0, -0.5);
        this.probe = new Mesh(g, this.probeMat);
        this.probe.name = 'flightOps:probe';
        this.jet.add(this.probe);
      }
      const k = Math.max(0, Math.min(1, a.probePos));
      this.probe.visible = k > 0.02;
      // Base aft of the tip, slightly low; the rod grows toward the tip as the probe comes out.
      this.probe.position.set(c.right, c.up - 0.2, -c.fwd + PROBE_LEN_M);
      this.probe.quaternion.setFromUnitVectors(_a.set(0, 0, -1), _b.set(0, 0.2, -PROBE_LEN_M).normalize());
      this.probe.scale.set(1, 1, Math.max(0.01, k * Math.hypot(0.2, PROBE_LEN_M)));
    } else if (this.probe) this.probe.visible = false;
    this.jet.updateMatrixWorld(true);
    const w = this.tipMark.getWorldPosition(_f).divideScalar(UNIT_PER_M);
    T.update(a, a.connected ? T.toFrame(w) : undefined);
  }

  /** Tanker-frame target the receiver closes on: the basket at rest (or on the tip) or the boom nozzle. */
  private aarTarget(): TankerFrameVec | null {
    const a = this.state?.aar, T = this.tanker;
    if (!a || !T) return null;
    if (a.connected) return a.tip;
    return T.tanker.drogue ? basketRest(T.tanker) : boomPoint(T.tanker);
  }

  /** Approach reference: the aim point (units) and the landing heading. Airfield: aim point north of the threshold. */
  private aimRef(out: Vector3): number {
    const s = this.state;
    if (s?.aar && this.tanker) {
      out.copy(this.tanker.position).multiplyScalar(UNIT_PER_M);
      return s.aar.tankerHeading;
    }
    if (s?.ship && this.carrier && s.launch && this.hold) {
      // Launch: the spot the jet was held on, along the ship's heading.
      const h = s.ship.heading, a = this.hold.a, c = this.hold.c;
      out.set(s.ship.x + Math.sin(h) * a + Math.cos(h) * c, this.carrier.ship.deckHeightM, s.ship.z - Math.cos(h) * a + Math.sin(h) * c).multiplyScalar(UNIT_PER_M);
      return h;
    }
    if (s?.ship && this.carrier) {
      const hl = landingHeading(s), u = this.overlay.aimPointM;
      out.set(s.ship.x + Math.sin(hl) * u, this.carrier.ship.deckHeightM, s.ship.z - Math.cos(hl) * u).multiplyScalar(UNIT_PER_M);
      return hl;
    }
    out.set(0, 0, -this.overlay.aimPointM * UNIT_PER_M);
    return 0;
  }

  private placeJet(scale: number): void {
    const s = this.state;
    if (!s) return;
    this.jet.scale.setScalar(scale);
    // In the air behind a tanker the model origin is the sim reference (the probe and receptacle key on it).
    _v.set(0, s.aar ? 0 : this.jet.groundClearanceM * scale, 0).applyQuaternion(this.jet.quaternion);
    this.jet.position.set(s.pos.x * UNIT_PER_M, s.pos.y * UNIT_PER_M, s.pos.z * UNIT_PER_M).add(_v);
    this.placeShadow(scale);
  }

  /** Metres from the eye (scene units) to the middle of the parked jets. */
  private parkedDistanceM(eye: Vector3): number {
    const s = this.state?.ship;
    if (s && this.carrier) return Math.hypot(eye.x / UNIT_PER_M - s.x - Math.sin(s.heading) * 130, eye.z / UNIT_PER_M - s.z + Math.cos(s.heading) * 130);
    return Math.hypot(eye.x / UNIT_PER_M + 300, eye.z / UNIT_PER_M + 760);
  }

  private makeShadowJet(aircraft: FlightOpsJetId): JetMesh {
    const j = new JetMesh(aircraft, this.side, this.stage.palette, { onReady: () => { this.shadowSet = false; this.stage.requestRender(); } }); // the loaded model needs the shadow paint again
    j.matrixAutoUpdate = false;
    j.visible = false;
    this.stage.scene.add(j);
    this.shadowSet = false;
    return j;
  }

  /**
   * The jet's shadow along the sun ray: on the deck while the ray meets it, else on the runway, the fields or the sea.
   * It thins out by about 300 m above the surface: a depth cue for the flare, the groove and the takeoff roll. Only
   * for the true-size jet, not behind a tanker.
   */
  private placeShadow(scale: number): void {
    const s = this.state, sun = this.stage.env?.sunDirection, j = this.shadowJet;
    j.visible = false;
    if (!s || !sun || s.aar || this.tanker || !this.jet.visible && this.mode !== 'cockpit' || scale > UNIT_PER_M * 1.5) return;
    let on: 'ground' | 'deck' = 'ground', y = 0;
    if (s.ship && this.carrier) {
      const H = this.carrier.ship.deckHeightM, t = Math.max(0, s.pos.y - H) / Math.max(0.15, sun.y), h = s.ship.heading;
      const dx = s.pos.x - sun.x * t - s.ship.x, dz = s.pos.z - sun.z * t - s.ship.z;
      const a = dx * Math.sin(h) - dz * Math.cos(h), c = dx * Math.cos(h) + dz * Math.sin(h);
      if (a > 0 && a < SHIP_HULL[this.carrier.shipId].lengthM && s.pos.y > H - 1) { const e = deckEdges(deckOutline(this.carrier.shipId), a); if (c > e[0] && c < e[1]) { on = 'deck'; y = H; } }
    }
    const k = 1 - Math.min(1, Math.max(0, (s.pos.y - y - 15) / 285));
    if (k <= 0.02) return;
    const m = this.shadowMats[on];
    m.opacity = 0.42 * k;
    if (this.shadowOn !== on || !this.shadowSet) { j.setMaterial(m); this.shadowOn = on; this.shadowSet = true; j.traverse(o => { o.renderOrder = ORDER.shadows; o.frustumCulled = false; }); }
    j.setConfig(this.jet.config);
    this.jet.updateMatrix();
    j.matrix.multiplyMatrices(flattenAlongSun(sun, y * UNIT_PER_M, 0.32 * UNIT_PER_M, _flat), this.jet.matrix);
    j.matrixWorldNeedsUpdate = true;
    j.visible = true;
  }

  /**
   * The pilot's eye in scene units and the jet's orientation (heading, pitch, bank): the cockpit camera's pose, for
   * a see-through HUD pass (render/forwardView.ts).
   */
  cockpitPose(s: FlightOpsState, pos: Vector3, q: Quaternion): void {
    orientationQuaternion(s.heading, s.pitch, s.bank, q);
    this.jetPoint(pos).add(_hp.set(0, (this.jet.groundClearanceM + 1.2) * UNIT_PER_M, -0.3 * this.jet.lengthM * UNIT_PER_M).applyQuaternion(q));
  }

  /** Scene objects a see-through HUD must not show: the own jet, the approach guides and the clouds. */
  hudHidden(): Object3D[] {
    const out: Object3D[] = [this.jet, this.overlay, this.shadowJet, this.airfield.shadows];
    if (this.carrier) out.push(this.carrier.deckShadows);
    if (this.stage.env) out.push(this.stage.env.clouds);
    return out;
  }

  /** Jet reference point (units), for the camera. */
  private jetPoint(out: Vector3): Vector3 {
    const s = this.state;
    return s ? out.set(s.pos.x, s.pos.y, s.pos.z).multiplyScalar(UNIT_PER_M) : out.set(0, 0.2, 3);
  }

  private deckEffects(s: FlightOpsState): void {
    const fx = effectsFor(this.stage), ship = s.ship, L = s.launch;
    if (s.phase === 'crashed') {
      // Crashes stop the lesson clock. Hold the first readable instant of the splash or flash.
      const water = !!ship && s.pos.y <= 0;
      fx.show(burst(water ? 'water' : 'bomb', s.pos, s.t-.37, .61), s.t);
      return;
    }
    if (ship && this.carrier && this.hold && L?.kind === 'catapult' && L.strokeT !== undefined) {
      const age = s.t-L.strokeT;
      const h = ship.heading, f = shipFrame(s);
      const ahead = Math.min(f.a, SHIP_HULL[this.carrier.shipId].lengthM);
      const fade = Math.max(0,1-(s.t-(L.endT ?? s.t))/2);
      if (fade > 0 && age > 0) for (let i=0; i<24; i++) {
        const u = i/24, dt = age*(1-u), a = this.hold.a+(ahead-this.hold.a)*u, c = this.hold.c+Math.sin(23*i)*dt;
        fx.cloud.put(Kind.White,ship.x+Math.sin(h)*a+Math.cos(h)*c,this.carrier.ship.deckHeightM+.36+dt*.56,
          ship.z-Math.cos(h)*a+Math.sin(h)*c,1.12+dt*1.5,fade*.29,0,i+dt*.16);
      }
    }
    const touch = s.touchdown;
    if (!touch || !touch.gearDown) return;
    const age = s.t-touch.t;
    if (age<0 || age>1.9) return;
    for (let i=0; i<8; i++) {
      const x = (i%2 ? 1 : -1)*1.8, d = -i*.85;
      fx.cloud.put(Kind.White, touch.x+x*Math.cos(s.heading)+d*Math.sin(s.heading),
        (this.carrier?.ship.deckHeightM ?? 0)+.29+age, touch.z+x*Math.sin(s.heading)-d*Math.cos(s.heading),
        .73+age*1.87, .41*(1-age/1.9),0,i+age*.21);
    }
  }

  private frame(dt: number): void {
    if (this.disposed) return;
    const cam = this.stage.camera;
    const s = this.state;
    const aimP = _aim;
    const hl = this.aimRef(aimP);
    const carrier = !!(s?.ship && this.carrier);
    const launch = carrier && !!s?.launch && !!this.hold;
    const aar = !!(s?.aar && this.tanker);
    const view = this.mode === 'deck' && !launch ? 'chase'
      : (this.mode === 'wing' || this.mode === 'receiver') && !aar ? 'chase'
      : carrier && this.mode === 'tower' ? 'lso' : !carrier && this.mode === 'lso' ? 'tower' : this.mode;
    const jet = this.jetPoint(_t);
    const m = UNIT_PER_M;
    this.jet.visible = this.mode !== 'cockpit';
    if (s) this.deckEffects(s);


    if (this.mode === 'cockpit' && s) {
      if (cam.fov !== this.baseFov) { cam.fov = this.baseFov; cam.updateProjectionMatrix(); }
      const q = orientationQuaternion(s.heading, s.pitch, s.bank, _q);
      _v.set(0, (this.jet.groundClearanceM + 1.2) * m, -0.3 * this.jet.lengthM * m).applyQuaternion(q);
      cam.position.copy(jet).add(_v);
      cam.quaternion.copy(q);
      this.snap = false;
      this.placeJet(m);
      return;
    }

    let fov = this.baseFov;
    const want = _w;
    const look = _v;
    switch (view) {
      case 'chase': {
        // High and left of the jet, so on final the jet sits low right and the runway stays in view.
        const hq = headingQuaternion(s?.heading ?? 0, _q);
        want.set(-7 * m, 9 * m, 46 * m).applyQuaternion(hq).add(jet);
        _f.set(0, 0, -1).applyQuaternion(hq);
        // Along the heading, or between the jet and the aim point when the runway is ahead.
        look.set(0, 1 * m, -40 * m).applyQuaternion(hq).add(jet).sub(want).normalize();
        _a.copy(aimP).sub(jet);
        const ahead = Math.hypot(_a.x, _a.z) > 1e-6 ? (_f.x * _a.x + _f.z * _a.z) / Math.hypot(_a.x, _a.z) : 0;
        const k = Math.min(1, Math.max(0, (ahead - 0.3) / 0.5));
        if (k > 0) {
          _a.copy(aimP).sub(want).normalize();
          _b.copy(jet).sub(want).normalize();
          _a.add(_b).normalize();
          look.lerp(_a, k).normalize();
        }
        look.add(want);
        break;
      }
      case 'side': {
        // Abeam the approach, right of the landing direction (east of the north runway), looking across it:
        // the approach reads left to right. Frames the jet and the aim point.
        const fx = Math.sin(hl), fz = -Math.cos(hl), rx = Math.cos(hl), rz = Math.sin(hl);
        const along = (jet.x - aimP.x) * fx + (jet.z - aimP.z) * fz;
        const across = (jet.x - aimP.x) * rx + (jet.z - aimP.z) * rz;
        const cxw = aimP.x + fx * along / 2, czw = aimP.z + fz * along / 2;
        const base = aimP.y;
        const yc = Math.max(base + (jet.y - base) / 2, base + 0.02);
        const spanZ = Math.abs(along) * 1.3 + (carrier ? 0.25 : 0.4), spanY = Math.max(0, jet.y - base) * 1.3 + 0.1;
        const vf = (cam.getEffectiveFOV() * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
        const dist = Math.max(launch ? 0.12 : carrier ? 0.3 : 0.4, spanZ / 2 / Math.tan(hf), spanY / 2 / Math.tan(vf)) + Math.max(0, across);
        want.set(cxw + rx * dist, yc + dist * 0.14, czw + rz * dist);
        look.set(cxw, yc, czw);
        break;
      }
      case 'lso': {
        // LSO platform, port side aft, eye just above the deck, looking up the groove at the jet.
        if (s?.ship && this.carrier) {
          const fx = Math.sin(hl), fz = -Math.cos(hl), rx = Math.cos(hl), rz = Math.sin(hl);
          const sx = s.ship.x + fx * LSO_EYE.u + rx * LSO_EYE.v, sz = s.ship.z + fz * LSO_EYE.u + rz * LSO_EYE.v;
          want.set(sx * m, (this.carrier.ship.deckHeightM + LSO_EYE.h) * m, sz * m);
          look.copy(jet);
          const dist = want.distanceTo(jet) / m;
          if (dist < 30) look.set(want.x - fx * 0.2, want.y, want.z - fz * 0.2);
          // Zoom with range: about LSO_FRAME_M of sky around the jet, so the jet reads in the groove and the
          // deck is only a strip at the bottom.
          fov = clamp(2 * Math.atan(LSO_FRAME_M / 2 / Math.max(1, dist)) * 180 / Math.PI, LSO_FOV_MIN, this.baseFov);
          this.snap = true;   // the platform moves with the ship: no smoothing lag
        }
        break;
      }
      case 'deck': {
        // Shooter's view: on the deck ahead of and beside the held jet, outboard of it, looking at the jet;
        // stays on the deck and zooms as the jet flies off. No smoothing (the deck moves with the ship).
        if (s?.ship && this.carrier && this.hold) {
          const h = s.ship.heading, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
          const side = this.hold.c >= 0 ? 1 : -1;
          const a = this.hold.a + DECK_EYE.ahead, c = this.hold.c + side * DECK_EYE.beside;
          want.set((s.ship.x + fx * a + rx * c) * m, (this.carrier.ship.deckHeightM + DECK_EYE.h) * m, (s.ship.z + fz * a + rz * c) * m);
          look.copy(jet);
          const dist = want.distanceTo(jet) / m;
          fov = clamp(2 * Math.atan(DECK_FRAME_M / 2 / Math.max(1, dist)) * 180 / Math.PI, LSO_FOV_MIN, this.baseFov);
          this.snap = true;
        }
        break;
      }
      case 'wing':
      case 'receiver': {
        const a = s!.aar!, T = this.tanker!;
        const tgt = this.aarTarget()!;
        if (view === 'wing') {
          const e = T.tanker.drogue ? { ...WING_EYE.drogue, right: T.tanker.drogue.pod.right + WING_EYE.drogue.right, aft: T.tanker.drogue.pod.aft + WING_EYE.drogue.aft }
            : WING_EYE.boom;
          T.toWorld(e, want).multiplyScalar(m);
          look.copy(jet);
        } else {
          T.toWorld({ aft: a.rel.aft + this.jet.lengthM / 2 + RECEIVER_EYE.aft, right: a.tip.right, up: a.rel.up + RECEIVER_EYE.up }, want).multiplyScalar(m);
          T.toWorld(tgt, look).multiplyScalar(m);
        }
        this.snap = true;   // rides with the tanker: no smoothing lag
        break;
      }
      case 'tower': {
        const aim = this.overlay.aimPointM;
        want.set(0.25, 0.035, (-aim - 150) * m);
        look.copy(jet);
        break;
      }
    }
    if (aar) this.snap = true;   // 150 m/s behind the tanker: a smoothed camera would lag tens of metres
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const k = this.snap || dt <= 0 ? 1 : 1 - Math.exp(-dt * 5);
    if (this.snap) { this.camPos.copy(want); this.camLook.copy(look); this.snap = false; }
    else { this.camPos.lerp(want, k); this.camLook.lerp(look, k); }
    cam.position.copy(this.camPos);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.camLook);

    // Parked jets: full detail only close by.
    const parked = this.carrier?.parked ?? this.airfield.parked;
    parked.setNear(parked.children.length > 0 && this.parkedDistanceM(cam.position) < PARKED_DETAIL_M);

    // Screen-size floor for the jet in the distant views.
    const boost = view === 'side' || view === 'tower' ? this.boostPx : view === 'lso' ? Math.min(this.boostPx, 24) : 0;
    const d = cam.position.distanceTo(jet);
    this.placeJet(boostedScale(this.stage.pxPerUnit(d), NOMINAL_JET_M, boost));
    this.flames.update(!!s?.afterburner && s.phase !== 'crashed', s?.t ?? 0);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.offFrame();
    this.airfield.dispose();
    this.runway.dispose();
    this.launchDeck?.dispose();
    this.carrier?.dispose();
    this.tanker?.dispose();
    this.probe?.geometry.dispose();
    this.probeMat?.dispose();
    this.shadowJet.dispose();
    this.shadowMats.ground.dispose(); this.shadowMats.deck.dispose();
    this.overlay.dispose();
    this.nav.dispose();
    this.navNote.dispose();
    this.navAnchor.removeFromParent();
    this.flames.dispose();
    this.jet.dispose();
    this.root.removeFromParent();
    this.stage.camera.near = this.oldNear;
    this.stage.camera.fov = this.baseFov;
    this.stage.camera.updateProjectionMatrix();
  }
}
