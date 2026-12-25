import { describe, expect, test } from 'vitest';
import { FIGHTER_ORDER } from '../../data/aircraft';
import type { FighterId } from '../../data/types';
import { bearingTo } from '../../sim/math';
import { buildSortie, defaultSetup, sortieWorld } from './setup';
import { LOST_HOLD_S, ThreatWatch, beamHeading, beamSide } from './threat';

/** Fly straight in, press Notch when the first missile goes active, hold `holdS` after the RWR loses it, then turn back in. */
function notch(ac: FighterId, seed: number, holdS: number) {
  const setup = { ...defaultSetup(ac), seed };
  const w = sortieWorld(ac, setup), eng = buildSortie(w, ac, setup, 'metric');
  const me = w.get(eng.playerId)!, foe = w.get(eng.enemyIds[0])!;
  const watch = new ThreatWatch(w, me);
  let side = 0, id = '', quietAt: number | null = null, wentQuiet = false;
  while (w.t < 330 && me.alive) {
    watch.update();
    const c = me.rwr.find(x => x.state === 'missile');
    if (c && !side) { side = beamSide(me, watch.top()!); id = c.emitterId; me.cmd.altitude = me.pos.y - 3000; }
    if (side) {
      if (c) quietAt = null; else { quietAt ??= w.t; wentQuiet = true; }
      const d = watch.lost() ?? watch.top();
      me.cmd.heading = d && (quietAt === null || w.t - quietAt < holdS) ? beamHeading(me, d, side) : bearingTo(me.pos, foe.pos);
      if (!w.missiles.get(id)?.alive) break;
    }
    w.step(0.1);
  }
  return { fired: !!side, alive: me.alive, wentQuiet };
}

describe('the Notch aid against an active missile', () => {
  test.each(FIGHTER_ORDER)('%s: held while the RWR is quiet it beats the missile, without chaff', ac => {
    for (const seed of [1, 2, 3]) {
      const r = notch(ac, seed, LOST_HOLD_S);
      if (!r.fired) continue;      // a Fox 1 bandit: no active seeker to notch
      expect(r.alive, `seed ${seed}`).toBe(true);
      expect(r.wentQuiet).toBe(true);
    }
  }, 60_000);
  test('turning back in the moment the RWR goes quiet gets you hit', () => {
    const runs = FIGHTER_ORDER.flatMap(ac => [1, 2, 3].map(seed => notch(ac, seed, 0))).filter(r => r.fired);
    expect(runs.filter(r => !r.alive).length).toBeGreaterThan(runs.length / 2);
  }, 60_000);
});
