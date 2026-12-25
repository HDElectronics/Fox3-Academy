/**
 * The Sortie's bandit levels must get harder from Rookie to Ace, and every jet must be able to win some fights
 * against the Rookie. The app's scripted pilot (sortie/autopilot.ts) flies the default 1v1 of all ten jets against
 * each level with fixed seeds. It flies every jet the same plain way (it does not save its Fox 1s or use its heat
 * seekers), so its win rate compares the levels, not the jets. The levels are trainer choices, not DCS values.
 */
import { describe, expect, it } from 'vitest';
import type { FighterId } from '../../src/data/types';
import type { AiSkill } from '../../src/sim/types';
import { AIRCRAFT, FIGHTER_ORDER } from '../../src/data/aircraft';
import { AI_SKILLS } from '../../src/sim/ai';
import { ScriptedPilot } from '../../src/pages/sortie/autopilot';
import { buildSortie, defaultSetup, sortieEnd, sortieWorld } from '../../src/pages/sortie/setup';

const SEEDS = 3;

function wins(ac: FighterId, skill: AiSkill): number {
  let n = 0;
  for (let k = 1; k <= SEEDS; k++) {
    const setup = { ...defaultSetup(ac), skill, seed: 1000 + 37 * k };
    const w = sortieWorld(ac, setup);
    w.record = false;
    const eng = buildSortie(w, ac, setup, AIRCRAFT[ac].units);
    const pilot = new ScriptedPilot(w, eng.playerId, eng.enemyIds);
    let r = null;
    while (!(r = sortieEnd(w, eng))) { pilot.step(); w.step(0.25); }
    if (r.outcome === 'win') n++;
  }
  return n;
}

describe('bandit levels', () => {
  const total = (skill: AiSkill) => FIGHTER_ORDER.reduce((a, ac) => a + wins(ac, skill), 0);

  it('get harder from Rookie to Ace, and every jet can beat the Rookie', () => {
    const rookie = FIGHTER_ORDER.map(ac => [ac, wins(ac, 'rookie')] as const);
    for (const [ac, n] of rookie) expect(n, `${ac} against the Rookie`).toBeGreaterThan(0);
    const t = { rookie: rookie.reduce((a, [, n]) => a + n, 0), regular: total('regular'), veteran: total('veteran'), ace: total('ace') };
    const seen = JSON.stringify(t);
    expect(t.rookie, seen).toBeGreaterThan(t.regular + 5);
    expect(t.regular, seen).toBeGreaterThan(t.veteran);
    expect(t.veteran, seen).toBeGreaterThanOrEqual(t.ace);
    expect(t.ace, seen).toBeLessThan(t.rookie / 2);
  }, 120_000);

  it('open fire earlier and notch better with skill', () => {
    const order = (['rookie', 'regular', 'veteran', 'ace'] as const).map(s => AI_SKILLS[s]);
    for (let i = 1; i < order.length; i++) {
      expect(order[i]!.launchFrac).toBeGreaterThan(order[i - 1]!.launchFrac);
      expect(order[i]!.notchErrDeg).toBeLessThan(order[i - 1]!.notchErrDeg);
    }
  });
});
