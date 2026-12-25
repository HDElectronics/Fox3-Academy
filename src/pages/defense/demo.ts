/**
 * [OWNER: page-defense] "Show me": a pilot that flies a drill by doing what the coach says, with a human reaction time,
 * and keeps a list of the keys it pressed (pure, no DOM). The page lights its buttons live and never saves its result.
 */
import type { DrillId } from './drills';
import { coachNow } from './coachNow';
import { MANEUVER_LABEL, type Maneuver } from './pilot';
import type { DrillRunner } from './runner';

/** The late drill shows what being late costs, and free practice has no one right answer: no demo there. */
export const canDemo = (drill: DrillId): boolean => drill === 'lock' || drill === 'pitbull' || drill === 'drag';

/** Seconds from the coach's words to the press, and between chaff bundles. */
const REACT_S = 0.8, CHAFF_EVERY_S = 1;
const KEYS: Partial<Record<Maneuver, string>> = { 'notch-l': '1', 'notch-r': '2', drag: '3' };

export interface DemoPress { t: number; what: Maneuver | 'chaff'; text: string; key: string }

export class DemoPilot {
  /** Every press, chaff bundles counted in one entry. */
  readonly presses: (DemoPress & { count: number })[] = [];
  private askedAt: number | null = null;
  private lastChaff = -Infinity;
  constructor(private chaffKey: string, private notch: 'notch-l' | 'notch-r' = 'notch-l') {}

  /** Call before each tick. Returns the key it pressed now, if any. */
  step(run: DrillRunner): DemoPress | null {
    if (!run.canFly()) return null;
    const c = coachNow(run), t = run.world.t;
    const want: Maneuver | null = /press 1 or 2/.test(c.text) ? this.notch : /press 3/.test(c.text) ? 'drag' : null;
    if (!want) this.askedAt = null;
    else {
      this.askedAt ??= t;
      if (t - this.askedAt >= REACT_S && run.maneuver(want)) return this.pressed({ t, what: want, text: MANEUVER_LABEL[want], key: KEYS[want] ?? '' });
    }
    if (c.chaff && t - this.lastChaff >= CHAFF_EVERY_S && run.chaff()) {
      this.lastChaff = t;
      return this.pressed({ t, what: 'chaff', text: 'Chaff', key: this.chaffKey });
    }
    return null;
  }

  private pressed(p: DemoPress): DemoPress {
    const last = this.presses[this.presses.length - 1];
    if (last && last.what === p.what && p.what === 'chaff') last.count++; else this.presses.push({ ...p, count: 1 });
    return p;
  }
}
