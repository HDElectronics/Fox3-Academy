import { afterEach, expect, it, vi } from 'vitest';
import { sound } from '../../ui/sound/mixer';
import { JtacController } from './jtac';
import { makeNineLine } from './nineLine';
import { buildCasScenario } from './scenario';
import { speak } from './sound';

afterEach(() => { vi.restoreAllMocks(); });

function setup() {
  const sc = buildCasScenario('talk-on');
  const jtac = new JtacController(sc.world, sc, makeNineLine(sc, 'wp'), {
    lineGapS: 0, markRangeM: Infinity, aim: () => ({ kind: 'none' }),
  });
  const radio = vi.spyOn(sound, 'radio');
  const queue = (text: string) => {
    speak({ from: 'jtac', text, t: 0, verified: false }, jtac, sc);
    return radio.mock.calls.at(-1)![1]!;
  };
  return { sc, jtac, queue };
}

it('drops the rest of a damage report or clearance after a kill or a new attack', () => {
  const { sc, jtac, queue } = setup();
  jtac.state = 'cleared';
  const engage = queue('No effect on the target. Cleared to engage.');
  const bda = queue('No effect on the target.');
  expect(engage()).toBe(true);
  jtac.attacks++;
  expect(engage()).toBe(false);
  expect(bda()).toBe(true);
  sc.world.groundUnits.get(sc.targets[0])!.alive = false;
  expect(bda()).toBe(false);
});

it('allows a requested talk-on after clearance until the smoke or offset changes', () => {
  const { sc, jtac, queue } = setup();
  jtac.state = 'inbound'; jtac.step(); jtac.step();
  jtac.state = 'cleared'; jtac.act('what-target'); jtac.step();
  const valid = queue(jtac.calls.at(-1)!.text);
  expect(valid()).toBe(true);
  sc.world.endMark(jtac.markId!);
  expect(valid()).toBe(false);
});
