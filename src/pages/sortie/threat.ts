/**
 * The threat the autopilot aids and the coach work against (pure, no DOM): the RWR's priority contact, or the active
 * missile that just dropped off the RWR. When you notch it, its seeker loses you and the RWR goes quiet while it still
 * flies: turn back in and it finds you again. The coach only uses how long ago it was seen (never truth); the Notch
 * and Cold aids keep flying against the missile itself, as the Defense autopilot does.
 */
import { bearingTo, elevationTo, wrap2Pi } from '../../sim/math';
import type { Aircraft, EntityId } from '../../sim/types';
import type { World } from '../../sim/world';
import { beamAngleAt } from '../defense/pilot';

/** After an active missile drops off your RWR, hold the defence this long (s, trainer choice). */
export const LOST_HOLD_S = 12;

/** True bearing (rad) and elevation (rad) from your jet. */
export interface Direction { bearing: number; elevation: number }

export class ThreatWatch {
  private last: (Direction & { t: number; id: EntityId; seen: number }) | null = null;
  constructor(private world: World, private me: Aircraft) {}

  /** Call every sim step: remembers the active missile your RWR shows. */
  update(): void {
    const { me } = this;
    const c = me.rwr.find(x => x.state === 'missile');
    if (c) {
      const bearing = wrap2Pi(me.heading + c.bearing);
      this.last = { t: c.lastSeen, id: c.emitterId, bearing, elevation: c.elevation, seen: bearing };
      return;
    }
    const m = this.last && this.lost() ? this.world.missiles.get(this.last.id) : undefined;
    if (this.last && m?.alive) { this.last.bearing = bearingTo(me.pos, m.pos); this.last.elevation = elevationTo(me.pos, m.pos); }
  }

  /**
   * The missile that dropped off the RWR less than LOST_HOLD_S ago: how long ago it was last on it (s) and where the
   * RWR last had it (`seen`, true bearing: for the coach).
   */
  lost(): (Direction & { ago: number; seen: number }) | null {
    const { last, world, me } = this;
    if (!last || me.rwr.some(x => x.state === 'missile')) return null;
    const ago = world.t - last.t;
    return ago < LOST_HOLD_S ? { bearing: last.bearing, elevation: last.elevation, ago, seen: last.seen } : null;
  }

  /** What to defend against now; null when the RWR is quiet. A new launch beats a missile that lost you. */
  top(): Direction | null {
    const c = this.me.rwr[0], lost = this.lost();
    if (lost && c?.state !== 'launch') return lost;
    return c ? { bearing: wrap2Pi(this.me.heading + c.bearing), elevation: c.elevation } : null;
  }
}

/** Heading that puts the threat on the beam, descent included. `side` +1: it ends at your 9 o'clock, -1: at your 3. */
export const beamHeading = (me: Aircraft, d: Direction, side: number): number => wrap2Pi(d.bearing + side * beamAngleAt(me.pitch, d.elevation));
/** The side that needs the smaller turn. */
export const beamSide = (me: Aircraft, d: Direction): number => (Math.sin(me.heading - d.bearing) >= 0 ? 1 : -1);
