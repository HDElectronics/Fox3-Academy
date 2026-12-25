/**
 * [OWNER: page-radar-lab] What the lab's radar keys do (pure, no DOM): each key turns the radar state into the scan
 * change it commands. The page binds them and the exercise tests press them, so a step can never show a key that
 * does not move what the step checks.
 */
import { AIRCRAFT } from '../../data/aircraft';
import type { FighterId } from '../../data/types';
import type { Units } from '../../app/format';
import { buildRadarPicture } from '../../sim/picture';
import type { ScanChange } from '../../sim/radar';
import { D2R, R2D } from '../../sim/math';
import type { EntityId, RadarState } from '../../sim/types';
import type { World } from '../../sim/world';
import { strobeNearCursor, type ExerciseId } from './exercises';
import { elevationFor } from './geometry';
import type { LabKeys } from './labKeys';

export type Dir = 1 | -1;
export type ScanStep = (st: RadarState) => ScanChange;

/** FC3 Russian height-difference step (m) and expected-range step (m). */
export const HEIGHT_STEP_M = 500;
export const EXPECTED_STEP_M = 5000;

const next = <T>(list: readonly T[], i: number, dir: Dir): T => list[Math.max(0, Math.min(list.length - 1, i + dir))]!;

/** One press of each radar control. `widths`: the azimuth half-widths (deg) on offer now, any order. */
export function scanSteps(ac: FighterId, units: Units, widths: () => number[]) {
  const r = AIRCRAFT[ac].radar;
  const ru = AIRCRAFT[ac].display === 'ru-hud';
  const cursorStep = units === 'metric' ? 1000 : 1852;
  return {
    /** Russian jets step the height difference at the expected range (range-angle aiming); others step 0.5°. */
    elevation: (dir: Dir): ScanStep => st => {
      if (!ru) return { elCenter: st.elCenter + dir * 0.5 * D2R };
      const R = Math.max(1000, st.expectedRange ?? st.cursor.range);
      return { elCenter: elevationFor(R * Math.tan(st.elCenter) + dir * HEIGHT_STEP_M, R) * D2R };
    },
    /** FC3 Russian range-angle aiming: the entered height difference stays, so the tilt changes. */
    expected: (dir: Dir): ScanStep => st => ({ expectedRange: (st.expectedRange ?? st.cursor.range) + dir * EXPECTED_STEP_M }),
    zone: (dir: Dir): ScanStep => st => {
      const pos = r.azCenterOptionsDeg;
      if (!pos) return { azCenter: st.azCenter + dir * 5 * D2R };
      const now = st.azCenter * R2D;
      const i = pos.reduce((best, v, k) => (Math.abs(v - now) < Math.abs(pos[best]! - now) ? k : best), 0);
      return { azCenter: next(pos, i, dir) * D2R };
    },
    width: (dir: Dir): ScanStep => st => {
      const opts = widths().slice().sort((a, b) => a - b);
      if (!opts.length) return {};
      const i = opts.indexOf(Math.round(st.azHalf * R2D));
      return { azHalf: next(opts, i < 0 ? 0 : i, dir) * D2R };
    },
    range: (dir: Dir): ScanStep => st => {
      const scales = r.rangeScalesKm.map(k => k * 1000);
      const i = scales.indexOf(st.rangeScale);
      return { rangeScale: next(scales, i < 0 ? 0 : i, dir) };
    },
    cursor: (up: number, right: number): ScanStep => st => ({
      cursor: { az: st.cursor.az + right * D2R, range: Math.max(500, Math.min(st.rangeScale, st.cursor.range + up * cursorStep)) },
    }),
  };
}

/** Chord text → the scan change one press commands, for every radar key the lab binds in this jet. */
export function scanKeyMap(keys: LabKeys, steps: ReturnType<typeof scanSteps>): Record<string, ScanStep> {
  const out: Record<string, ScanStep> = {};
  const pair = (p: { a: string; b: string } | null, a: ScanStep, b: ScanStep) => { if (p) { out[p.a] = a; out[p.b] = b; } };
  pair(keys.elev, steps.elevation(1), steps.elevation(-1));
  pair(keys.zone, steps.zone(-1), steps.zone(1));
  pair(keys.width, steps.width(1), steps.width(-1));
  pair(keys.range, steps.range(-1), steps.range(1));
  pair(keys.expRange, steps.expected(1), steps.expected(-1));
  out[';'] = steps.cursor(1, 0);
  out['.'] = steps.cursor(-1, 0);
  out[','] = steps.cursor(0, -1);
  out['/'] = steps.cursor(0, 1);
  return out;
}

/**
 * What the jet's lock key acts on: the strobe under the cursor in the jammer exercise, else the contact (brick or
 * track) nearest the cursor azimuth. Null: nothing there.
 */
export function lockKeyTarget(world: World, me: { id: EntityId; radar: RadarState }, exId: ExerciseId, units: Units): EntityId | null {
  const st = me.radar, at = st.cursor.az * R2D;
  if (exId === 'jam') return strobeNearCursor(st.strobes.map(x => ({ targetId: x.targetId, azDeg: x.az * R2D })), at);
  const pic = buildRadarPicture(world, me.id, { units });
  if (!pic) return null;
  return strobeNearCursor([...pic.bricks, ...pic.tracks].map(x => ({ targetId: x.targetId, azDeg: x.az * R2D })), at, 4);
}
