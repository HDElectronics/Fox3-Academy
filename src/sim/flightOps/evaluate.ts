/**
 * [OWNER: sim] Pattern grading: live approach geometry, gates in flight order, and a debrief score.
 *
 * Gates (a gate only appears once the aircraft reaches it, so a lesson started on final has fewer gates):
 * - initial: crossing the threshold northbound. Altitude ±100 ft, speed ±20 kt of the published numbers.
 * - break: a left turn of 45°+ bank that starts over or past the runway. Peak g within ±0.75 of the break g.
 * - downwind, abeam: checked when abeam the aim point southbound. Altitude ±50 ft; distance ±0.2 nm;
 *   gear down and landing flaps.
 * - ninety: heading passes east in the final turn. Gear down, AoA in the band.
 * - groove: entering the last 1 nm. Graded at touchdown: on speed 60 %+ of the final, glide RMS ≤ 0.7°,
 *   lineup RMS ≤ 1°.
 * - touchdown: no crash, inside the zone. Zone (a trainer choice): from 350 ft short of to 1000 ft past the aim
 *   point, and never short of the threshold. Sink above FIRM_LANDING_MS passes the gate but costs 5 points and is
 *   named in the verdict; above HARD_LANDING_MS it is a crash, and the debrief gives the sink and the limit.
 * Jets without flap control (M-2000C) are graded on the gear only; their notes never mention flaps.
 *
 * TakeoffEvaluator (#24) grades brakeRelease, rotate, liftoff, gearUp and climb; see its class comment.
 * CarrierEvaluator (#26) grades the Case I pass and gives the DCS-format LSO grade; see its class comment.
 * LaunchEvaluator (#27) grades the deck launch sequence and the climb-out; see its class comment.
 * AarEvaluator (#28) grades the refuelling: rejoin, pre-contact, contact, envelope, disconnect.
 */
import { M_PER_FT, M_PER_NM, MPS_PER_KT, R2D, D2R, clamp } from '../math';
import { FIRM_LANDING_MS, HARD_LANDING_MS, aimPointM, aoaCue, configWarnings, headingErr, loadFactor, noFlapControl, rotateAtKt } from './model';
import {
  RUNWAY, type AarScore, type ApproachGeometry, type ApproachScore, type CarrierGradeMark, type CarrierScore, type FlightOpsJetData,
  type FlightOpsState, type GateId, type GateResult, type LaunchScore, type LsoCall, type TakeoffScore,
} from './types';
import { LAUNCH_CLIMB_M, launchPowerNeed } from './launch';
import { carrierData, carrierGeometry, shipData, shipFrame, targetWire } from './carrier';
import { LSO_THRESHOLDS } from './lso';

export const TOUCHDOWN_ZONE_FT = { short: 350, long: 1000 } as const;
const FINAL_M = M_PER_NM;

/** Touchdown zone along z (runway frame): [near, far] = [zMax, zMin]. */
export function touchdownZone(d: FlightOpsJetData): { zNear: number; zFar: number } {
  const aim = aimPointM(d);
  return { zNear: -Math.max(0, aim - TOUCHDOWN_ZONE_FT.short * M_PER_FT), zFar: -(aim + TOUCHDOWN_ZONE_FT.long * M_PER_FT) };
}

export function approachGeometry(s: FlightOpsState, d: FlightOpsJetData): ApproachGeometry {
  const rangeM = s.pos.z + aimPointM(d);
  const glideErrDeg = Math.atan2(s.pos.y, Math.max(rangeM, 1)) * R2D - d.glideDeg.value;
  // Lineup angle as a localizer at the far end of the runway sees it.
  const lineupErrDeg = Math.atan2(s.pos.x, s.pos.z + RUNWAY.lengthM) * R2D;
  const headingOk = Math.abs(Math.atan2(Math.sin(s.heading), Math.cos(s.heading))) < 30 * D2R;
  const onFinal = s.phase === 'air' && rangeM > 0 && rangeM <= FINAL_M && headingOk && Math.abs(s.pos.x) < 600;
  return { rangeM, glideErrDeg, lineupErrDeg, onFinal };
}

const ft = (m: number) => Math.round(m / M_PER_FT);
const kts = (ms: number) => Math.round(ms / MPS_PER_KT);
const fpm = (ms: number) => Math.round(Math.abs(ms) * 196.85);
/** The two touchdown sink limits as the debrief gives them, ft/min. */
const limitFpm = (ms: number) => Math.round(fpm(ms) / 10) * 10;

const LABELS: Record<GateId, string> = {
  sequence: 'Sequence', shot: 'Shot', handsOff: 'Hands off', cleanUp: 'Clean up', clearingTurn: 'Clearing turn',
  initial: 'Initial', break: 'Break', downwind: 'Downwind', abeam: 'Abeam', ninety: 'Ninety', groove: 'Groove',
  touchdown: 'Touchdown', brakeRelease: 'Brake release', rotate: 'Rotate', liftoff: 'Liftoff', gearUp: 'Gear up',
  climb: 'Climb', rejoin: 'Rejoin', precontact: 'Pre-contact', contact: 'Contact', envelope: 'Envelope',
  disconnect: 'Disconnect',
};

export class ApproachEvaluator {
  private readonly gates = new Map<GateId, GateResult>();
  private prev: { z: number; heading: number; t: number } | null = null;
  private breakStart: { t: number; z: number } | null = null;
  private breakPeakG = 0;
  private breakMaxBank = 0;
  private grooveAt: number | null = null;
  private finalT = 0;
  private onSpeedT = 0;
  private glideSq = 0;
  private glideSum = 0;
  private lineupSq = 0;
  private lineupSum = 0;
  private done = false;
  private crash: string | null = null;
  /** Sink at touchdown when it was firm (ft/min), else null. */
  private firmFpm: number | null = null;

  constructor(private readonly d: FlightOpsJetData) {}

  private pass(id: GateId, t: number, ok: boolean, notes: string[]) {
    if (!this.gates.has(id)) this.gates.set(id, { id, label: LABELS[id], passedAt: t, ok, notes });
  }

  update(s: FlightOpsState): void {
    if (this.done) return;
    const d = this.d;
    const p = this.prev;
    const dt = p ? Math.max(0, s.t - p.t) : 0;
    const north = Math.abs(Math.atan2(Math.sin(s.heading), Math.cos(s.heading))) < 45 * D2R;
    const south = Math.abs(Math.atan2(Math.sin(s.heading - Math.PI), Math.cos(s.heading - Math.PI))) < 45 * D2R;
    const aim = aimPointM(d);

    if (s.phase === 'air' && p) {
      // Initial: crossing the threshold northbound, gear up.
      if (!this.gates.has('initial') && p.z > 0 && s.pos.z <= 0 && north && !s.gearDown && !this.gates.has('groove')) {
        const alt = ft(s.pos.y), want = d.pattern.initialAltFt.value;
        const spd = kts(s.speed), wantKt = d.pattern.initialKt.value;
        this.pass('initial', s.t, Math.abs(alt - want) <= 100 && Math.abs(spd - wantKt) <= 20,
          [`${alt} ft, want ${want} ±100`, `${spd} kt, want ${wantKt} ±20`]);
      }
      // Break: start, then graded when the turn reaches south.
      if (!this.breakStart && !this.gates.has('break') && this.gates.has('initial') && s.bank < -45 * D2R) {
        this.breakStart = { t: s.t, z: s.pos.z };
      }
      if (this.breakStart && !this.gates.has('break')) {
        this.breakPeakG = Math.max(this.breakPeakG, loadFactor(s, d));
        this.breakMaxBank = Math.max(this.breakMaxBank, -s.bank);
        if (south) {
          const want = d.pattern.breakG.value;
          const g = Math.round(this.breakPeakG * 10) / 10;
          const where = this.breakStart.z <= 0;
          const past = Math.round(-this.breakStart.z / M_PER_FT);
          this.gates.set('break', {
            id: 'break', label: LABELS.break, passedAt: this.breakStart.t,
            ok: where && Math.abs(g - want) <= 0.75,
            notes: [`${g} g peak, want ${want}`, where ? `Broke ${past} ft past the threshold` : 'Broke short of the threshold',
              `${Math.round(this.breakMaxBank * R2D)}° bank`],
          });
        }
      }
      // Downwind and abeam: crossing abeam the aim point southbound.
      if (!this.gates.has('abeam') && south && s.pos.x < 0 && p.z < -aim && s.pos.z >= -aim) {
        const alt = ft(s.pos.y), want = d.pattern.downwindAltFt.value;
        const noFlaps = noFlapControl(d);
        const cfg = s.gearDown && (noFlaps || s.flapIndex >= d.landingFlap);
        const cfgNote = noFlaps ? (cfg ? 'Gear down' : 'Not configured: gear') : (cfg ? 'Gear down, landing flaps' : 'Not configured: gear and landing flaps');
        this.pass('downwind', s.t, Math.abs(alt - want) <= 50,
          [`${alt} ft, want ${want} ±50`, `${kts(s.speed)} kt`]);
        const nm = Math.round((-s.pos.x / M_PER_NM) * 100) / 100, wantNm = d.pattern.abeamNm.value;
        this.pass('abeam', s.t, Math.abs(nm - wantNm) <= 0.2 && cfg,
          [`${nm} nm abeam, want ${wantNm} ±0.2`, cfgNote]);
      }
      // Ninety: heading passes east in the final turn.
      if (!this.gates.has('ninety') && this.gates.has('abeam') && s.pos.x < 0 && p.heading > Math.PI / 2 && p.heading < Math.PI * 1.1 && s.heading <= Math.PI / 2 && s.heading > 0) {
        const cue = aoaCue(s, d);
        this.pass('ninety', s.t, s.gearDown && cue === 'on',
          [`${ft(s.pos.y)} ft`, `AoA ${s.aoa.toFixed(1)} ${d.aoa.unit === 'deg' ? '°' : 'units'} (${cue === 'on' ? 'on speed' : cue})`]);
      }
    }

    // Final samples.
    const g = approachGeometry(s, d);
    if (g.onFinal && s.gearDown && g.rangeM > 0.1 * M_PER_NM) {
      if (this.grooveAt === null) this.grooveAt = s.t;
      this.finalT += dt;
      if (aoaCue(s, d) === 'on') this.onSpeedT += dt;
      this.glideSq += g.glideErrDeg ** 2 * dt; this.glideSum += g.glideErrDeg * dt;
      this.lineupSq += g.lineupErrDeg ** 2 * dt; this.lineupSum += g.lineupErrDeg * dt;
    }

    if (s.phase !== 'air' && (s.touchdown || s.phase === 'crashed')) this.finish(s);
    this.prev = { z: s.pos.z, heading: s.heading, t: s.t };
  }

  private finish(s: FlightOpsState) {
    this.done = true;
    this.crash = s.phase === 'crashed' ? (s.crashReason ?? 'Crashed') : null;
    if (this.crash === 'Hard landing' && s.touchdown) this.crash = `Hard landing, ${fpm(s.touchdown.vsMs)} ft/min against a limit of ${limitFpm(HARD_LANDING_MS)}`;
    const d = this.d;
    const f = this.finals();
    if (this.grooveAt !== null) {
      this.pass('groove', this.grooveAt,
        (f.onSpeed ?? 0) >= 0.6 && (f.glide ?? 9) <= 0.7 && (f.lineup ?? 9) <= 1,
        [
          `On speed ${Math.round((f.onSpeed ?? 0) * 100)} % of the final`,
          `Glide path ${(f.glide ?? 0).toFixed(2)}° RMS`,
          `Lineup ${(f.lineup ?? 0).toFixed(2)}° RMS`,
        ]);
    }
    const td = s.touchdown;
    const notes: string[] = [];
    let ok = false;
    if (td) {
      const zone = touchdownZone(d);
      const past = Math.round(-td.z / M_PER_FT);
      notes.push(`${past} ft past the threshold, aim ${d.aimPointFt.value}`, `${Math.round(td.vsMs * 196.85)} ft/min`);
      ok = s.phase !== 'crashed' && td.z <= zone.zNear && td.z >= zone.zFar;
      if (s.phase !== 'crashed' && td.vsMs < -FIRM_LANDING_MS) {
        this.firmFpm = fpm(td.vsMs);
        notes.push(`Firm: want under ${limitFpm(FIRM_LANDING_MS)}`);
      }
    }
    if (s.phase === 'crashed') notes.push(this.crash?.startsWith('Hard') ? `Hard landing: limit ${limitFpm(HARD_LANDING_MS)}` : s.crashReason ?? 'Crashed');
    this.pass('touchdown', td?.t ?? s.t, ok, notes);
  }

  private finals() {
    if (this.finalT <= 0) return { onSpeed: null, glide: null, lineup: null, glideMean: 0, lineupMean: 0 };
    return {
      onSpeed: this.onSpeedT / this.finalT,
      glide: Math.sqrt(this.glideSq / this.finalT),
      lineup: Math.sqrt(this.lineupSq / this.finalT),
      glideMean: this.glideSum / this.finalT,
      lineupMean: this.lineupSum / this.finalT,
    };
  }

  /** Whether the touchdown landed in the zone (null before touchdown). */
  private inZone(): boolean | null {
    const g = this.gates.get('touchdown');
    if (!g) return null;
    return g.ok;
  }

  score(): ApproachScore {
    const f = this.finals();
    const gates = [...this.gates.values()].sort((a, b) => a.passedAt - b.passedAt);
    const touchdownInZone = this.inZone();
    const base: ApproachScore = {
      gates, glideRmsDeg: f.glide, lineupRmsDeg: f.lineup, onSpeedFraction: f.onSpeed, touchdownInZone,
      total: null, verdict: null,
    };
    if (!this.done) return base;
    if (this.crash) return { ...base, total: 0, verdict: `Crashed: ${this.crash.toLowerCase()}.` };

    const okCount = gates.filter(g => g.ok).length;
    let total = (56 * okCount) / Math.max(1, gates.length);
    total += f.glide === null ? 0 : 14 * clamp(1 - f.glide / 1.0, 0, 1);
    total += f.lineup === null ? 0 : 10 * clamp(1 - f.lineup / 1.5, 0, 1);
    total += 10 * (f.onSpeed ?? 0);
    total += touchdownInZone ? 10 : 0;
    total -= this.firmFpm === null ? 0 : 5;
    total = Math.round(clamp(total, 0, 100));

    const faults: string[] = [];
    if (this.firmFpm !== null) faults.push(`firm touchdown at ${this.firmFpm} ft/min, ease the nose up to stay under ${limitFpm(FIRM_LANDING_MS)}`);
    if (f.glide !== null && f.glide > 0.5) faults.push(f.glideMean > 0 ? 'high in the groove' : 'low in the groove');
    if (f.lineup !== null && f.lineup > 0.8) faults.push(f.lineupMean > 0 ? 'right of centreline' : 'left of centreline');
    if (f.onSpeed !== null && f.onSpeed < 0.6) faults.push('off speed on final');
    if (!touchdownInZone) faults.push('touchdown outside the zone');
    if (!faults.length) faults.push(...gates.filter(g => !g.ok).map(g => `${g.label.toLowerCase()} out of limits`));
    const head = total >= 85 ? 'Good pass' : total >= 70 ? 'Fair pass' : total >= 50 ? 'Below average pass' : 'Poor pass';
    const verdict = faults.length ? `${head}: ${faults.join(', ')}.` : `${head}. On speed, on glide path, in the zone.`;
    return { ...base, total, verdict };
  }
}

/** Takeoff climb gate height, feet above the field. */
export const TAKEOFF_CLIMB_FT = 1000;
/** Rotation tolerance around Vr − early pull (or Vr), knots. */
export const ROTATE_TOL_KT = 5;
/** Climb gate: at least Vr + this many knots at 1000 ft. */
const CLIMB_MIN_OVER_VR_KT = 20;
const TAKEOFF_GATES: GateId[] = ['brakeRelease', 'rotate', 'liftoff', 'gearUp', 'climb'];

/**
 * Takeoff grading (#24). Gates appear as they are flown:
 * - brakeRelease: the roll starts with the throttle at MIL or above (power set before release).
 * - rotate: the nose comes up within ±5 kt of Vr − early pull, or of Vr.
 * - liftoff: pitch at liftoff inside the band, no tail strike.
 * - gearUp: gear handle up in a climb, below the gear limit (fails as soon as the jet passes the limit gear down).
 * - climb: 1000 ft above the field climbing, gear up, at least Vr + 20 kt.
 * Total = 20 per passed gate; a crash scores 0. The verdict is a short pilot line.
 */
export class TakeoffEvaluator {
  private readonly gates = new Map<GateId, GateResult>();
  private done = false;
  private crash: string | null = null;
  private tailStrike = false;
  private rotKt: number | null = null;
  private liftPitch: number | null = null;

  constructor(private readonly d: FlightOpsJetData) {}

  private pass(id: GateId, t: number, ok: boolean, notes: string[]) {
    if (!this.gates.has(id)) this.gates.set(id, { id, label: LABELS[id], passedAt: t, ok, notes });
  }

  update(s: FlightOpsState): void {
    if (this.done) return;
    const r = s.takeoff;
    if (!r) return;
    const t = this.d.takeoff;
    const vr = t.vrKt.value;
    const kt = s.speed / MPS_PER_KT;
    this.tailStrike ||= r.tailStrike;

    if (r.brakeReleaseT !== undefined && !this.gates.has('brakeRelease')) {
      const pct = Math.round(s.throttle * 100);
      const ok = s.throttle >= 0.9;
      const want = t.afterburner.value ? 'MIL, then full afterburner' : 'MIL';
      this.pass('brakeRelease', r.brakeReleaseT, ok,
        [ok ? `Released at ${s.afterburner ? 'afterburner' : 'MIL'}` : `Released at ${pct} % throttle, want ${want}`]);
    }
    if (r.rotateKt !== undefined && r.rotateT !== undefined && !this.gates.has('rotate')) {
      const at = rotateAtKt(this.d);
      const k = Math.round(r.rotateKt);
      this.rotKt = r.rotateKt;
      const ok = Math.abs(r.rotateKt - at) <= ROTATE_TOL_KT || Math.abs(r.rotateKt - vr) <= ROTATE_TOL_KT;
      const want = at !== vr ? `${Math.round(at)} (Vr ${vr} less ${vr - at})` : `Vr ${vr}`;
      this.pass('rotate', r.rotateT, ok, [`Rotated at ${k} kt, want ${want} ±${ROTATE_TOL_KT}`]);
    }
    if (r.liftoffT !== undefined && !this.gates.has('liftoff')) {
      const p = Math.round((r.liftoffPitchDeg ?? 0) * 10) / 10;
      this.liftPitch = p;
      const [lo, hi] = t.pitchDeg.value;
      const inBand = p >= lo && p <= hi;
      const notes = [`${Math.round(r.liftoffKt ?? kt)} kt, ${p.toFixed(1)}° pitch, want ${lo}–${hi}°`];
      if (this.tailStrike) notes.push(`Tail strike: ${Math.round(r.maxPitchOnGroundDeg * 10) / 10}° on the runway, limit ${t.tailStrikeDeg.value}°`);
      this.pass('liftoff', r.liftoffT, inBand && !this.tailStrike, notes);
    }
    const limit = t.gearUpMaxKt.value;
    if (!this.gates.has('gearUp')) {
      if (r.gearUpT !== undefined) {
        const g = Math.round(r.gearUpKt ?? kt);
        const climbing = r.liftoffT !== undefined && s.vs > 0;
        this.pass('gearUp', r.gearUpT, climbing && (r.gearUpKt ?? kt) <= limit,
          [`Gear up at ${g} kt, limit ${limit}`, climbing ? 'Positive climb' : 'Not climbing at gear up']);
      } else if (s.phase === 'air' && s.gearDown && kt > limit) {
        this.pass('gearUp', s.t, false, [`Gear still down at ${Math.round(kt)} kt, limit ${limit}`]);
      }
    }
    if (s.phase === 'air' && r.liftoffT !== undefined && s.pos.y >= TAKEOFF_CLIMB_FT * M_PER_FT) {
      if (!this.gates.has('gearUp')) this.pass('gearUp', s.t, false, ['Gear still down at 1000 ft']);
      const gearUp = !s.gearDown;
      const fast = kt >= vr + CLIMB_MIN_OVER_VR_KT;
      const over = configWarnings(s, this.d).overspeed;
      const notes = [`${TAKEOFF_CLIMB_FT} ft at ${Math.round(kt)} kt, ${Math.round(s.vs * 196.85)} ft/min`];
      if (!fast) notes.push(`Slow: want ${vr + CLIMB_MIN_OVER_VR_KT} kt or more`);
      if (over) notes.push(over === 'gear' ? 'Gear overspeed' : 'Flap overspeed');
      this.pass('climb', s.t, s.vs > 0 && gearUp && fast && !over, notes);
      this.done = true;
    }
    if (s.phase === 'crashed') { this.done = true; this.crash = s.crashReason ?? 'Crashed'; }
  }

  score(): TakeoffScore {
    const gates = TAKEOFF_GATES.map(id => this.gates.get(id)).filter((g): g is GateResult => !!g);
    const base: TakeoffScore = { gates, tailStrike: this.tailStrike, total: null, verdict: null };
    if (!this.done) return base;
    if (this.crash) return { ...base, total: 0, verdict: `Crashed: ${this.crash.toLowerCase()}.` };
    const byId = (id: GateId) => this.gates.get(id);
    const total = Math.round((100 * gates.filter(g => g.ok).length) / TAKEOFF_GATES.length);
    const faults: string[] = [];
    if (byId('brakeRelease')?.ok === false) faults.push('power not set before brake release');
    const rot = byId('rotate');
    if (rot && !rot.ok) {
      faults.push(this.rotKt !== null && this.rotKt < rotateAtKt(this.d) ? 'early rotation' : 'late rotation');
    }
    if (this.tailStrike) faults.push('tail strike');
    else if (byId('liftoff')?.ok === false) {
      faults.push((this.liftPitch ?? 0) > this.d.takeoff.pitchDeg.value[1] ? 'over-rotated' : 'under-rotated');
    }
    if (byId('gearUp')?.ok === false) faults.push('gear up late');
    if (byId('climb')?.ok === false) faults.push('climb out of limits');
    const head = total >= 100 ? 'Good takeoff' : total >= 80 ? 'Fair takeoff' : 'Poor takeoff';
    const verdict = faults.length ? `${head}: ${faults.join(', ')}.` : `${head}. Power set, rotated on speed, gear up in the climb.`;
    return { ...base, total, verdict };
  }
}

// ---------------------------------------------------------------------------------------------- carrier (#26)

export type GrooveMark = 'X' | 'IM' | 'IC' | 'AR';
/** Groove segments by range to the ramp, nm: X start, IM in the middle, IC in close, AR at the ramp. */
export const GROOVE_SEGMENTS: readonly { id: GrooveMark; fromNm: number }[] = [
  { id: 'X', fromNm: 0.45 }, { id: 'IM', fromNm: 0.2 }, { id: 'IC', fromNm: 0.05 }, { id: 'AR', fromNm: 0 },
];
/** Comment bands (a little, normal, a lot), from the LSO thresholds: a little = 0.4 × the call threshold. */
export const GRADE_BANDS = {
  H: [1.0, LSO_THRESHOLDS.highDeg, LSO_THRESHOLDS.highFarDeg],
  LO: [0.6, LSO_THRESHOLDS.lowDeg, LSO_THRESHOLDS.lowFarDeg],
  LU: [0.7, LSO_THRESHOLDS.lineupDeg, LSO_THRESHOLDS.lineupFarDeg],
  /** AoA off the middle of the on-speed band, in half-band widths. */
  AOA: [1, 2, 3],
} as const;
/** Sink rate against the glide-path sink: NERD below, TMRD above. */
export const SINK_BANDS = { nerd: 0.5, tmrd: 1.6 } as const;
/** Throttle at touchdown that counts as the touchdown power (the throttle lags the lever). */
export const TOUCHDOWN_POWER_MIN = 0.85;
/** Trainer tolerance on the groove time band, seconds; ball call window around the ball range, nm. */
export const GROOVE_TOL_S = 2;
export const BALL_WINDOW_NM = { early: 0.15, late: 0.25 } as const;
const GRADE_BASE: Record<CarrierGradeMark, number> = { _OK_: 100, OK: 90, '(OK)': 75, '---': 55, B: 40, OWO: 40, WO: 30, C: 10 };

type Magnitude = 0 | 1 | 2 | 3;
export interface CarrierComment { code: 'H' | 'LO' | 'F' | 'SLO' | 'LUL' | 'LUR' | 'NERD' | 'TMRD'; mark: GrooveMark; mag: 1 | 2 | 3 }

/** DCS comment text: "(LO)IC" a little, "LOIC", "_LO_IC" a lot. */
export const commentText = (c: CarrierComment) =>
  c.mag === 1 ? `(${c.code})${c.mark}` : c.mag === 3 ? `_${c.code}_${c.mark}` : `${c.code}${c.mark}`;

const mag = (v: number, bands: readonly number[]): Magnitude => (v > bands[2]! ? 3 : v > bands[1]! ? 2 : v > bands[0]! ? 1 : 0);

/** Time-integrated groove samples for one segment. */
export interface GrooveSegment { t: number; glide: number; lineup: number; aoa: number; sink: number; ideal: number }
const emptySeg = (): GrooveSegment => ({ t: 0, glide: 0, lineup: 0, aoa: 0, sink: 0, ideal: 0 });

/** Comments from per-segment means (pure; exported for tests). */
export function grooveComments(segs: Partial<Record<GrooveMark, GrooveSegment>>): CarrierComment[] {
  const out: CarrierComment[] = [];
  for (const { id } of GROOVE_SEGMENTS) {
    const s = segs[id];
    if (!s || s.t <= 0) continue;
    const g = s.glide / s.t, l = s.lineup / s.t, a = s.aoa / s.t;
    const add = (code: CarrierComment['code'], m: Magnitude) => { if (m) out.push({ code, mark: id, mag: m }); };
    add('H', mag(g, GRADE_BANDS.H));
    add('LO', mag(-g, GRADE_BANDS.LO));
    add('LUL', mag(-l, GRADE_BANDS.LU));
    add('LUR', mag(l, GRADE_BANDS.LU));
    add('SLO', mag(a, GRADE_BANDS.AOA));
    add('F', mag(-a, GRADE_BANDS.AOA));
    if (s.ideal > 0) {
      const r = s.sink / s.ideal;
      if (r < SINK_BANDS.nerd) add('NERD', 2);
      else if (r > SINK_BANDS.tmrd) add('TMRD', 2);
    }
  }
  return out;
}

export interface CarrierPassSummary {
  crashed: boolean; waveoff: boolean; ownWaveoff: boolean; bolter: boolean; wire: number | null;
  targetWire: number; comments: CarrierComment[]; ballCalled: boolean; powerOk: boolean;
}

/**
 * DCS-format grade from a finished pass (pure; exported for tests):
 * crash → C; LSO waveoff → WO; own waveoff → OWO; bolter → B. A trap scores penalties: 1 per "a little",
 * 3 per normal comment (4 in close or at the ramp), 6 per "a lot", 2 each for no ball call and power not
 * at the touchdown setting. A lot in close or at the ramp → C (cut pass). 0 on the target wire → _OK_;
 * ≤ 3 → OK; ≤ 6 → (OK); else --- (no grade).
 */
export function carrierGrade(p: CarrierPassSummary): { grade: CarrierGradeMark; penalty: number } {
  if (p.crashed) return { grade: 'C', penalty: 99 };
  if (p.waveoff) return { grade: 'WO', penalty: 0 };
  if (p.ownWaveoff) return { grade: 'OWO', penalty: 0 };
  if (p.bolter || p.wire === null) return { grade: 'B', penalty: 0 };
  let pen = 0;
  for (const c of p.comments) {
    const late = c.mark === 'IC' || c.mark === 'AR';
    if (c.mag === 3 && late) return { grade: 'C', penalty: 99 };
    pen += c.mag === 1 ? 1 : c.mag === 2 ? (late ? 4 : 3) : 6;
  }
  if (!p.ballCalled) pen += 2;
  if (!p.powerOk) pen += 2;
  const grade: CarrierGradeMark = pen === 0 && p.wire === p.targetWire ? '_OK_' : pen <= 3 ? 'OK' : pen <= 6 ? '(OK)' : '---';
  return { grade, penalty: pen };
}

const CODE_WORDS: Record<CarrierComment['code'], string> = {
  H: 'high', LO: 'low', F: 'fast', SLO: 'slow', LUL: 'lined up left', LUR: 'lined up right',
  NERD: 'not enough rate of descent', TMRD: 'too much rate of descent',
};
const MARK_WORDS: Record<GrooveMark, string> = { X: 'at the start', IM: 'in the middle', IC: 'in close', AR: 'at the ramp' };
export const commentWords = (c: CarrierComment) =>
  `${c.mag === 1 ? 'a little ' : c.mag === 3 ? 'very ' : ''}${CODE_WORDS[c.code]} ${MARK_WORDS[c.mark]}`;

/**
 * Case I grading (#26). Gates in flight order, each appearing when flown (ship frame: a ahead of the ramp,
 * c to starboard):
 * - initial: passing the ramp on the BRC, gear up. Altitude ±100 ft, speed ±20 kt.
 * - break: bank past 45° after the initial; graded on reaching downwind. Ahead of the ramp and within 4 nm.
 *   The published interval (between jets) is a note.
 * - downwind, abeam: passing the ramp southbound on the port side. Altitude ±50 ft; abeam distance inside the
 *   published band ±0.1 nm with gear, landing flaps and hook down.
 * - ninety: heading passes 90° off the BRC in the 180. Altitude inside the band ±50 ft, gear down, on speed.
 * - groove: wings level on the centreline to touchdown. Time inside the band ±GROOVE_TOL_S (Case I passes
 *   only); ball called inside the ball range window (0.15 nm early to 0.25 nm late).
 * - touchdown: wire caught, touchdown power (MIL for the Tomcat, no afterburner).
 * The pass ends at a trap or bolter, a crash, or on leaving the groove (or flying past the landing area): after
 * an LSO waveoff that is WO, else an own waveoff (OWO). Grade and comments: `carrierGrade`, `grooveComments`. total = 0.75 × grade base +
 * 25 × passed-gate fraction; a crash scores 0.
 */
export class CarrierEvaluator {
  private readonly gates = new Map<GateId, GateResult>();
  private prev: { a: number; heading: number; t: number } | null = null;
  private initialT: number | null = null;
  private breakStart: { t: number; a: number } | null = null;
  private grooveT: number | null = null;
  private ballRangeNm: number | null = null;
  private readonly segs: Partial<Record<GrooveMark, GrooveSegment>> = {};
  private done = false;
  private summary: CarrierPassSummary | null = null;
  private calls: LsoCall[] = [];
  private crash: string | null = null;

  constructor(private readonly d: FlightOpsJetData) {}

  private pass(id: GateId, t: number, ok: boolean, notes: string[]) {
    if (!this.gates.has(id)) this.gates.set(id, { id, label: LABELS[id], passedAt: t, ok, notes });
  }

  update(s: FlightOpsState): void {
    if (this.done || !s.ship) return;
    const d = this.d;
    const c = carrierData(d);
    const sf = shipFrame(s);
    const g = carrierGeometry(s);
    const brc = s.ship.heading;
    const off = (h: number, from = s.heading) => Math.abs(Math.atan2(Math.sin(from - h), Math.cos(from - h)));
    const p = this.prev;
    const dt = p ? Math.max(0, s.t - p.t) : 0;
    if (s.lso) this.calls = s.lso.calls;

    if (s.phase === 'air' && p) {
      if (!this.gates.has('initial') && p.a < 0 && sf.a >= 0 && off(brc) < 45 * D2R && !s.gearDown) {
        this.initialT = s.t;
        const alt = ft(s.pos.y), want = c.pattern.initialAltFt.value;
        const spd = kts(s.speed), wantKt = c.pattern.initialKt.value;
        this.pass('initial', s.t, Math.abs(alt - want) <= 100 && Math.abs(spd - wantKt) <= 20,
          [`${alt} ft, want ${want} ±100`, `${spd} kt, want ${wantKt} ±20`]);
      }
      if (this.gates.has('initial') && !this.breakStart && s.bank < -45 * D2R) this.breakStart = { t: s.t, a: sf.a };
      if (this.breakStart && !this.gates.has('break') && off(brc + Math.PI) < 45 * D2R) {
        const nm = Math.round((this.breakStart.a / M_PER_NM) * 100) / 100;
        const after = Math.round(this.breakStart.t - (this.initialT ?? this.breakStart.t));
        const [i0, i1] = c.pattern.breakIntervalS.value;
        this.pass('break', this.breakStart.t, nm >= 0 && nm <= 4,
          [nm >= 0 ? `Broke ${nm} nm ahead of the ramp, ${after} s after it` : 'Broke before passing the ramp',
            `Break interval ${i0}–${i1} s between jets; break before 4 nm`]);
      }
      if (!this.gates.has('abeam') && p.a > 0 && sf.a <= 0 && sf.c < 0 && off(brc + Math.PI) < 45 * D2R) {
        const alt = ft(s.pos.y), want = c.pattern.downwindAltFt.value;
        this.pass('downwind', s.t, Math.abs(alt - want) <= 50, [`${alt} ft, want ${want} ±50`, `${kts(s.speed)} kt`]);
        const nm = Math.round((-sf.c / M_PER_NM) * 100) / 100;
        const [lo, hi] = c.pattern.abeamNm.value;
        const flaps = noFlapControl(d) || s.flapIndex >= d.landingFlap;
        const cfg = s.gearDown && flaps && !!s.hookDown;
        const missing = [!s.gearDown && 'gear', !flaps && 'landing flaps', !s.hookDown && 'hook'].filter(Boolean).join(', ');
        this.pass('abeam', s.t, nm >= lo - 0.1 && nm <= hi + 0.1 && cfg,
          [`${nm} nm abeam, want ${lo}–${hi}`, cfg ? 'Gear, flaps and hook down' : `Not configured: ${missing}`]);
      }
      if (!this.gates.has('ninety') && this.gates.has('abeam') && off(brc) <= Math.PI / 2 && off(brc, p.heading) > Math.PI / 2) {
        const alt = ft(s.pos.y);
        const [n0, n1] = c.pattern.ninetyAltFt.value;
        const cue = aoaCue(s, d);
        this.pass('ninety', s.t, alt >= n0 - 50 && alt <= n1 + 50 && s.gearDown && cue === 'on',
          [`${alt} ft, want ${n0}–${n1}`, `AoA ${s.aoa.toFixed(1)} ${d.aoa.unit === 'deg' ? '°' : 'units'} (${cue === 'on' ? 'on speed' : cue})`]);
      }
      // Groove: from wings level on the centreline.
      if (this.grooveT === null && g.inGroove && Math.abs(s.bank) < 10 * D2R && Math.abs(g.headingErr) < 10 * D2R) this.grooveT = s.t;
      if (s.lso?.ballCalled && this.ballRangeNm === null) this.ballRangeNm = Math.round((g.rangeM / M_PER_NM) * 100) / 100;
      if (this.grooveT !== null && g.inGroove) {
        const nm = g.rangeM / M_PER_NM;
        const mark = GROOVE_SEGMENTS.find(x => nm >= x.fromNm)?.id ?? 'AR';
        const seg = (this.segs[mark] ??= emptySeg());
        const [lo, hi] = d.aoa.band.value;
        seg.t += dt;
        seg.glide += g.glideErrDeg * dt;
        seg.lineup += g.lineupErrDeg * dt;
        seg.aoa += ((s.aoa - (lo + hi) / 2) / Math.max(0.1, (hi - lo) / 2)) * dt;
        seg.sink += -s.vs * dt;
        seg.ideal += g.glideSinkMs * dt;
      }
    }

    // Pass end. A waveoff ends the pass once the jet leaves the groove (or crashes, or lands anyway).
    const waveoff = !!s.lso?.waveoff;
    const left = s.phase === 'air' && (this.grooveT !== null || waveoff)
      && ((g.u < 0 && !g.inGroove) || g.u > shipData(s).landingAreaLengthM);
    if (s.phase === 'crashed') this.finish(s, { crash: s.crashReason ?? 'Crashed', waveoff });
    else if (s.trap) this.finish(s, { waveoff });
    else if (left) this.finish(s, waveoff ? { waveoff } : { own: true });
    this.prev = { a: sf.a, heading: s.heading, t: s.t };
  }

  private finish(s: FlightOpsState, o: { crash?: string; own?: boolean; waveoff: boolean } | { own: true }) {
    this.done = true;
    const endT = s.trap?.t ?? s.t;
    this.crash = 'crash' in o ? o.crash ?? null : null;
    const c = carrierData(this.d);
    if (this.grooveT !== null) {
      const notes: string[] = [];
      let ok = true;
      const [g0, g1] = c.pattern.grooveS.value;
      const secs = Math.round(endT - this.grooveT);
      if (this.gates.has('ninety')) {
        ok = secs >= g0 - GROOVE_TOL_S && secs <= g1 + GROOVE_TOL_S;
        notes.push(`${secs} s in the groove, want ${g0}–${g1}`);
      } else notes.push(`${secs} s in the groove (started in the groove)`);
      const ball = c.pattern.ballNm.value;
      if (this.ballRangeNm === null) { ok = false; notes.push('No ball call'); }
      else {
        ok &&= this.ballRangeNm <= ball + BALL_WINDOW_NM.early && this.ballRangeNm >= ball - BALL_WINDOW_NM.late;
        notes.push(`Ball called at ${this.ballRangeNm} nm, want about ${ball}`);
      }
      this.pass('groove', this.grooveT, ok, notes);
    }
    const trap = s.trap;
    const wantMil = c.touchdownPower.value === 'MIL';
    const powerOk = !!trap && trap.powerAtTouchdown >= TOUCHDOWN_POWER_MIN && !(wantMil && trap.powerAtTouchdown > 1);
    if (trap || this.crash) {
      const notes: string[] = [];
      if (trap) {
        notes.push(trap.wire !== null ? `${trap.wire} wire` : 'Bolter');
        const pct = Math.round(Math.min(1, trap.powerAtTouchdown) * 100);
        notes.push(trap.powerAtTouchdown > 1 ? (wantMil ? 'Afterburner at touchdown: MIL only' : 'Afterburner at touchdown')
          : powerOk ? `${wantMil ? 'MIL' : 'Max power'} at touchdown` : `${pct} % power at touchdown, want ${wantMil ? 'MIL' : 'max'}`);
      }
      if (this.crash) notes.push(this.crash);
      this.pass('touchdown', trap?.t ?? s.t, !!trap && trap.wire !== null && powerOk && !this.crash, notes);
    }
    this.summary = {
      crashed: !!this.crash, waveoff: 'waveoff' in o && o.waveoff, ownWaveoff: 'own' in o && !!o.own, bolter: !!trap?.bolter,
      wire: trap?.wire ?? null, targetWire: targetWire(shipData(s)), comments: grooveComments(this.segs),
      ballCalled: this.ballRangeNm !== null, powerOk,
    };
  }

  score(): CarrierScore {
    const gates = [...this.gates.values()].sort((a, b) => a.passedAt - b.passedAt);
    const sm = this.summary;
    const base: CarrierScore = {
      gates, grade: null, comments: [], wire: sm?.wire ?? null, bolter: sm?.bolter ?? false,
      waveoff: sm?.waveoff ?? false, calls: [...this.calls], total: null, verdict: null,
    };
    if (!this.done || !sm) return base;
    const { grade } = carrierGrade(sm);
    const words = sm.comments.map(commentWords);
    const trapped = sm.wire !== null && !sm.crashed;
    if (trapped && !sm.ballCalled) words.push('no ball call');
    if (trapped && !sm.powerOk) words.push('power not set at touchdown');
    const okFrac = gates.length ? gates.filter(g => g.ok).length / gates.length : 0;
    const total = this.crash ? 0 : Math.round(clamp(0.75 * GRADE_BASE[grade] + 25 * okFrac, 0, 100));
    const tail = words.length ? `: ${words.join(', ')}.` : '.';
    const wire = sm.wire !== null ? `, ${sm.wire} wire` : '';
    const lead: Record<CarrierGradeMark, string> = {
      _OK_: 'Perfect pass', OK: 'OK pass', '(OK)': 'Fair pass', '---': 'No grade', C: 'Cut pass', B: 'Bolter',
      WO: 'Waved off', OWO: 'Own waveoff',
    };
    const verdict = this.crash ? `Cut pass: ${this.crash.toLowerCase()}.` : `${lead[grade]}${wire}${tail}`;
    return { ...base, grade, comments: sm.comments.map(commentText), total, verdict };
  }
}

// ---------------------------------------------------------------------------------------------- launch (#27)

/** Clearing turn: at least this heading change to the right side within the window after the launch. */
export const CLEARING_TURN_MIN_DEG = 10;
export const CLEARING_TURN_WINDOW_S = 30;

/**
 * Deck-launch grading (#27). Gates appear as they are flown:
 * - sequence (at the end of the stroke or the ramp): no sequence faults (refused hook-up or salute, steps out of
 *   order, wrong trim, FOD screens, special afterburner missing, heavy on a short position).
 * - shot: catapult power at the shot (no cold cat); ski-jump ramp speed at or above the minimum.
 * - handsOff (catapult): no stick from the salute to the end of the settle.
 * - cleanUp: gear up and flaps to the after-launch setting in a climb, below the gear limit.
 * - clearingTurn (catapult): 10°+ toward the published side within 30 s of the launch.
 * - climb: 1000 ft above the sea, climbing, gear up. Ends the grade.
 * Total = 100 × passed gates / expected gates; a crash scores 0.
 */
export class LaunchEvaluator {
  private readonly gates = new Map<GateId, GateResult>();
  private done = false;
  private crash: string | null = null;

  constructor(private readonly d: FlightOpsJetData) {}

  private pass(id: GateId, t: number, ok: boolean, notes: string[]) {
    if (!this.gates.has(id)) this.gates.set(id, { id, label: LABELS[id], passedAt: t, ok, notes });
  }

  private expected(): GateId[] {
    const l = this.d.launch;
    if (!l) return [];
    const cat = l.kind === 'catapult';
    return ['sequence', 'shot', ...(cat && l.steps.some(x => x.id === 'handsOff') ? ['handsOff' as const] : []), 'cleanUp',
      ...(cat && l.clearingTurn ? ['clearingTurn' as const] : []), 'climb'];
  }

  update(s: FlightOpsState): void {
    const L = s.launch;
    const l = this.d.launch;
    if (this.done || !L || !l) return;
    const kt = s.speed / MPS_PER_KT;
    if (L.endT !== undefined && !this.gates.has('sequence')) {
      const errs = [...L.errors];
      this.pass('sequence', L.endT, errs.length === 0, errs.length ? errs : ['Every step in order']);
      if (l.kind === 'catapult') {
        const need = launchPowerNeed(l, L.weight);
        const cold = L.outcome === 'cold cat';
        this.pass('shot', L.endT, !cold, [cold ? `Cold cat: power below ${need} at the shot` : `${need} at the shot, ${Math.round(L.endKt ?? 0)} kt off the stroke`]);
      } else {
        const short = L.outcome === 'short run';
        this.pass('shot', L.endT, !short, [`${Math.round(L.endKt ?? 0)} kt at the ramp, want ${Math.round(L.minKt ?? 0)} or more`]);
      }
    }
    if (L.stage === 'free' && l.kind === 'catapult' && this.expected().includes('handsOff') && !this.gates.has('handsOff')) {
      this.pass('handsOff', s.t, !L.handsOn, [L.handsOn ? 'Stick moved during the stroke or the settle' : 'Hands off through the stroke']);
    }
    const flapIdx = Math.max(0, this.d.flapLabels.indexOf(l.after.flapLabel));
    const limit = this.d.takeoff.gearUpMaxKt.value;
    if (L.endT !== undefined && s.phase === 'air' && !this.gates.has('cleanUp')) {
      const clean = !s.gearDown && (noFlapControl(this.d) || s.flapIndex === flapIdx);
      if (clean) this.pass('cleanUp', s.t, kt <= limit, [`Gear up, flaps ${l.after.flapLabel} at ${Math.round(kt)} kt, limit ${limit}`]);
      else if (kt > limit) this.pass('cleanUp', s.t, false, [`Not clean at ${Math.round(kt)} kt, limit ${limit}`]);
    }
    const side = l.clearingTurn?.value[L.station];
    if (side && L.endT !== undefined && L.endHeading !== undefined && !this.gates.has('clearingTurn')) {
      const turn = headingErr(s.heading, L.endHeading) * R2D;
      const toward = side === 'right' ? turn : -turn;
      if (toward >= CLEARING_TURN_MIN_DEG) this.pass('clearingTurn', s.t, true, [`Turned ${side} from catapult ${L.station}`]);
      else if (toward <= -CLEARING_TURN_MIN_DEG) this.pass('clearingTurn', s.t, false, [`Turned the wrong way: ${side} from catapult ${L.station}`]);
      else if (s.t - L.endT > CLEARING_TURN_WINDOW_S) this.pass('clearingTurn', s.t, false, [`No clearing turn: ${side} from catapult ${L.station}`]);
    }
    if (s.phase === 'air' && L.endT !== undefined && s.pos.y >= LAUNCH_CLIMB_M) {
      if (!this.gates.has('cleanUp')) this.pass('cleanUp', s.t, false, ['Not clean at 1000 ft']);
      if (side && !this.gates.has('clearingTurn')) this.pass('clearingTurn', s.t, false, [`No clearing turn: ${side} from catapult ${L.station}`]);
      this.pass('climb', s.t, s.vs > 0 && !s.gearDown, [`1000 ft at ${Math.round(kt)} kt, ${Math.round(s.vs * 196.85)} ft/min`]);
      this.done = true;
    }
    if (s.phase === 'crashed') { this.done = true; this.crash = s.crashReason ?? 'Crashed'; }
  }

  score(s?: FlightOpsState): LaunchScore {
    const order = this.expected();
    const gates = order.map(id => this.gates.get(id)).filter((g): g is GateResult => !!g);
    const outcome = s?.launch?.outcome ?? null;
    const errors = s?.launch ? [...s.launch.errors] : [];
    const base: LaunchScore = { gates, outcome, errors, total: null, verdict: null };
    if (!this.done) return base;
    if (this.crash) {
      const why = outcome === 'cold cat' ? 'cold cat, ' : outcome === 'short run' ? 'short run, ' : '';
      return { ...base, total: 0, verdict: `Crashed: ${why}${this.crash.toLowerCase()}.` };
    }
    const total = Math.round((100 * gates.filter(g => g.ok).length) / Math.max(1, order.length));
    const faults = gates.filter(g => !g.ok).map(g => g.label.toLowerCase());
    const head = total >= 100 ? 'Good launch' : total >= 80 ? 'Fair launch' : 'Poor launch';
    const verdict = faults.length ? `${head}: ${faults.join(', ')} out of limits.` : `${head}. Sequence in order, clean up, climb.`;
    return { ...base, total, verdict };
  }
}

/** Rejoin: closure at the pre-contact zone at or below this, knots. */
export const REJOIN_MAX_CLOSURE_KT = 15;
/** Contact closure tolerance around the jet's target band, knots (below, above). */
export const CONTACT_TOL_KT = [0.5, 1] as const;

/**
 * Refuelling grading (#28). Gates appear as they are flown (a lesson started in pre-contact has no rejoin gate):
 * - rejoin: entering the pre-contact zone at or below 15 kt of closure.
 * - precontact: cleared contact after a stable pre-contact (a contact without it fails the gate).
 * - contact: first contact; closure inside the jet's target band (−0.5 / +1 kt) with no bounce or miss before it.
 * - envelope: at the fuel target; no fault disconnects on the way.
 * - disconnect: the first disconnect after the fuel target; clean (backed out slowly, or the boom operator's).
 * Total = 100 × passed gates / expected gates; a crash scores 0.
 */
export class AarEvaluator {
  private readonly gates = new Map<GateId, GateResult>();
  private sawRejoin = false;
  private done = false;
  private crash: string | null = null;
  private completeT: number | null = null;
  private below: [number, number] | null = null;

  constructor(private readonly d: FlightOpsJetData) {}

  private pass(id: GateId, t: number, ok: boolean, notes: string[]) {
    if (!this.gates.has(id)) this.gates.set(id, { id, label: LABELS[id], passedAt: t, ok, notes });
  }

  private expected(): GateId[] {
    return [...(this.sawRejoin ? ['rejoin' as const] : []), 'precontact', 'contact', 'envelope', 'disconnect'];
  }

  update(s: FlightOpsState): void {
    const a = s.aar;
    const r = this.d.aar;
    if (this.done || !a || !r) return;
    if (s.phase === 'crashed') { this.done = true; this.crash = s.crashReason ?? 'Crashed'; return; }
    const kt = a.closureMs / MPS_PER_KT;
    if (a.stage === 'rejoin' && this.gates.size === 0) this.sawRejoin = true;
    if (this.sawRejoin && a.stage !== 'rejoin' && !this.gates.has('rejoin')) {
      const ok = kt <= REJOIN_MAX_CLOSURE_KT;
      this.pass('rejoin', s.t, ok, [`${kt.toFixed(1)} kt closure into pre-contact, want ${REJOIN_MAX_CLOSURE_KT} or less`]);
    }
    if (a.cleared && !this.gates.has('precontact')) this.pass('precontact', s.t, true, ['Stable in pre-contact: cleared contact']);
    const first = a.contacts[0];
    if (first && !this.gates.has('contact')) {
      const [lo, hi] = r.closureKt.value;
      const inBand = first.closureKt >= lo - CONTACT_TOL_KT[0] && first.closureKt <= hi + CONTACT_TOL_KT[1];
      const clean = a.bounces === 0 && a.misses === 0;
      const notes = [`${first.closureKt.toFixed(1)} kt closure at contact, want ${lo}–${hi}`];
      if (!clean) notes.push(`${a.bounces} bounce(s), ${a.misses} miss(es) before contact`);
      this.pass('precontact', first.t, false, ['Not stabilised in pre-contact']);
      this.pass('contact', first.t, inBand && clean, notes);
    }
    if (a.connected && a.belowPodM !== null && a.hoseBand === 'green') {
      const b = a.belowPodM;
      this.below = this.below ? [Math.min(this.below[0], b), Math.max(this.below[1], b)] : [b, b];
    }
    if (a.refuelComplete && this.completeT === null) {
      this.completeT = s.t;
      const faults = a.disconnects.filter(x => !x.clean);
      const notes = [`${Math.round(a.timeInEnvelopeS)} s in the envelope, ${Math.round(a.fuel)} ${a.fuelUnit} transferred`];
      if (faults.length) notes.push(`Disconnects: ${faults.map(x => x.reason.toLowerCase()).join(', ')}`);
      const hold = r.holdBelowPodM?.value;
      if (hold && this.below) notes.push(`Held ${this.below[0].toFixed(1)}–${this.below[1].toFixed(1)} m below the pod, want ${hold[0]}–${hold[1]}`);
      this.pass('envelope', s.t, faults.length === 0, notes);
    }
    const doneT = this.completeT;
    if (doneT !== null) {
      const last = a.disconnects.find(x => x.t >= doneT);
      if (last) {
        this.pass('disconnect', last.t, last.clean, [last.clean ? `${last.reason}: clean disconnect` : `${last.reason}: not clean`]);
        this.done = true;
      }
    }
  }

  score(s?: FlightOpsState): AarScore {
    const order = this.expected();
    const gates = order.map(id => this.gates.get(id)).filter((g): g is GateResult => !!g);
    const a = s?.aar;
    const base: AarScore = {
      gates, contacts: a?.contacts.length ?? 0, bounces: a?.bounces ?? 0, misses: a?.misses ?? 0,
      faultDisconnects: a?.disconnects.filter(x => !x.clean).length ?? 0, timeInEnvelopeS: a?.timeInEnvelopeS ?? 0,
      fuel: a?.fuel ?? 0, total: null, verdict: null,
    };
    if (!this.done) return base;
    if (this.crash) return { ...base, total: 0, verdict: `Crashed: ${this.crash.toLowerCase()}.` };
    const total = Math.round((100 * gates.filter(g => g.ok).length) / Math.max(1, order.length));
    const faults = gates.filter(g => !g.ok).map(g => g.label.toLowerCase());
    const head = total >= 100 ? 'Good refuelling' : total >= 80 ? 'Fair refuelling' : 'Poor refuelling';
    const verdict = faults.length ? `${head}: ${faults.join(', ')} out of limits.` : `${head}. Stable pre-contact, smooth contact, clean disconnect.`;
    return { ...base, total, verdict };
  }
}
