import { expect, it } from 'vitest';
import { JtacController, type AimState, type JtacAction } from '../../pages/cas/jtac';
import { lessonOrder } from '../../pages/cas/lessons';
import { makeNineLine, markFor, cardinal } from '../../pages/cas/nineLine';
import { buildCasScenario } from '../../pages/cas/scenario';
import { LSO_CALLS } from '../../sim/flightOps/lso';
import { recordings } from './radio';
import voice from '../../assets/sound/voice.json';

it('covers every LSO call and the full CAS dialogues for both pilots, including all talk-on parts', () => {
  const heard = new Set<string>();
  for (const text of Object.values(LSO_CALLS)) {
    const keys = recordings(text, 'lso');
    expect(keys, text).toHaveLength(1); heard.add(keys![0]);
  }
  for (let deg = 0; deg < 360; deg += 45) for (let m = 120; m <= 220; m += 10) {
    const keys = recordings(`From the mark, ${cardinal(deg)} ${m} m, 3 tanks. That is your target.`, 'jtac');
    expect(keys).toEqual([`mark-${cardinal(deg)}`, `mark-${m}`]); keys!.forEach(k => heard.add(k));
  }
  for (const jet of ['su25t', 'a10c'] as const) for (const lesson of lessonOrder(jet)) {
    const sc = buildCasScenario(lesson, 11, { jet }), w = sc.world;
    const nl = makeNineLine(sc, markFor(jet, lesson));
    let aim: AimState = { kind: 'none' };
    const j = new JtacController(w, sc, nl, { aim: () => aim, datalink: jet === 'a10c', lineGapS: 0,
      pilot: jet === 'a10c' ? 'Hawg 1' : 'Frogfoot 1', markRangeM: Infinity });
    const act = (...actions: JtacAction[]) => { for (const a of actions) { expect(j.act(a), a).toBe(true); j.step(); j.step(); } };
    act('check-in', 'ready-to-copy', 'ready-remarks', 'readback', 'what-target', 'unable', 'repeat-brief');
    if (jet === 'a10c') { j.cntco(); j.step(); j.wilco(); j.step(); }
    if (nl.mark !== 'none') {
      act('ip-inbound');
      if (nl.mark === 'laser') act('laser-on', 'shift', 'terminate', 'laser-on', 'spot');
      else act('contact-mark', 'what-target');
      sc.me.heading = Math.PI; act('in'); sc.me.heading = Math.PI / 4; act('in');
      aim = { kind: 'other', unitId: null }; act('in');
      aim = { kind: 'target', unitId: sc.targets[0] }; act('in');
    }
    for (let n = 0; n <= 3; n++) {
      if (n) w.groundUnits.get(sc.targets[n - 1])!.alive = false;
      j.state = 'cleared'; act(nl.mark === 'none' ? 'attack-complete' : 'off', 'request-bda');
    }
    act('check-out');
    w.emit({ type: 'ag-launch', t: 0, shooterId: sc.me.id, targetId: null, weaponId: 'test', weapon: 'vikhr', range: null });
    j.step(); j.step();
    for (const c of j.calls) {
      const keys = recordings(c.text, c.from);
      expect(keys, `${jet} ${lesson}: ${c.text}`).toBeDefined();
      keys!.forEach(k => heard.add(k));
    }
  }
  expect([...heard].sort()).toEqual(Object.keys(voice).sort());
});
