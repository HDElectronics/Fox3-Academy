/**
 * The landing sim moves in fixed 1/60 s steps; a 144 Hz screen draws more often than that. This gives the picture the
 * state between the last two steps, so jet, ship, tanker and camera move evenly at any refresh rate. Drawing only:
 * the sim's own state, the scoring and every number on the page stay on the real steps.
 */
import type { AarState, FlightOpsState, TankerFrameVec } from '../../sim/flightOps/types';
import { lerpAngle } from '../units';

type V = { x: number; y: number; z: number };
interface Pose {
  pos: V; heading: number; pitch: number; bank: number;
  ship: { x: number; z: number; heading: number } | null;
  aar: Pick<AarState, 'tankerPos' | 'tankerHeading' | 'tankerBank' | 'rel' | 'tip'> | null;
}
/** A step longer than this (m) is a restart, not flight: draw the new state as it is. */
const JUMP_M = 40;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixV = (a: V, b: V, k: number): V => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
const mixT = (a: TankerFrameVec, b: TankerFrameVec, k: number): TankerFrameVec => ({ ...b, aft: mix(a.aft, b.aft, k), right: mix(a.right, b.right, k), up: mix(a.up, b.up, k) });

export class StepSmoother {
  private before: Pose | null = null;

  /** Call right before each sim step. */
  remember(s: FlightOpsState): void {
    const a = s.aar;
    this.before = {
      pos: { ...s.pos }, heading: s.heading, pitch: s.pitch, bank: s.bank,
      ship: s.ship ? { x: s.ship.x, z: s.ship.z, heading: s.ship.heading } : null,
      aar: a ? { tankerPos: { ...a.tankerPos }, tankerHeading: a.tankerHeading, tankerBank: a.tankerBank, rel: { ...a.rel }, tip: { ...a.tip } } : null,
    };
  }

  /** Forget the last step (restart, another start). */
  clear(): void { this.before = null; }

  /** The state to draw, `k` (0..1) of the way from the step before the last to the last one. */
  at(s: FlightOpsState, k: number): FlightOpsState {
    const b = this.before;
    if (!b || k >= 1 || Math.hypot(s.pos.x - b.pos.x, s.pos.y - b.pos.y, s.pos.z - b.pos.z) > JUMP_M) return s;
    const t = Math.max(0, k), out: FlightOpsState = {
      ...s, pos: mixV(b.pos, s.pos, t), heading: lerpAngle(b.heading, s.heading, t), pitch: mix(b.pitch, s.pitch, t), bank: lerpAngle(b.bank, s.bank, t),
    };
    if (s.ship && b.ship) out.ship = { ...s.ship, x: mix(b.ship.x, s.ship.x, t), z: mix(b.ship.z, s.ship.z, t), heading: lerpAngle(b.ship.heading, s.ship.heading, t) };
    if (s.aar && b.aar) out.aar = {
      ...s.aar, tankerPos: mixV(b.aar.tankerPos, s.aar.tankerPos, t), tankerHeading: lerpAngle(b.aar.tankerHeading, s.aar.tankerHeading, t),
      tankerBank: mix(b.aar.tankerBank, s.aar.tankerBank, t), rel: mixT(b.aar.rel, s.aar.rel, t), tip: mixT(b.aar.tip, s.aar.tip, t),
    };
    return out;
  }
}
