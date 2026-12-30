import { describe, expect, it } from 'vitest';
import { buildCasScenario, bearingDeg, type CasLessonId, type CasScenario } from './scenario';
import { lineText, makeNineLine, markFor } from './nineLine';
import { JtacController, type AimState, type JtacAction } from './jtac';
import { A10cHotas, GUN_ROUNDS_PER_S, LONG_PRESS_S, type HotasHost, type Markpoint } from './a10cHotas';
import { A10cCdu } from './a10cCdu';
import { a10cAim, casSnap } from './snap';
import { A10C_LESSON_ORDER, CAS_LESSON_ORDER, lessonOrder, lessonsFor, progressKey, LESSONS, type CasSnap } from './lessons';

const LOG: string[] = [];

function setup(lesson: CasLessonId, opts: { aim?: () => AimState; now?: () => number } = {}) {
  const sc = buildCasScenario(lesson, 11, { jet: 'a10c' });
  const nl = makeNineLine(sc, markFor('a10c', lesson));
  let hotas!: A10cHotas;
  const j = new JtacController(sc.world, sc, nl, {
    aim: () => (opts.aim ? opts.aim() : a10cAim(sc, hotas.spiSource)), pilot: 'Hawg 1', datalink: true, weapons: 'GBU-12',
  });
  const host: HotasHost = {
    world: () => sc.world, me: () => sc.me, jtac: () => j, steerpoint: () => sc.ip, targets: () => sc.targets,
    friendlies: () => [{ id: sc.jtac, label: 'JTAC' }], log: t => { LOG.push(t); }, canFire: () => true,
    ...(opts.now ? { now: opts.now } : {}),
  };
  hotas = new A10cHotas(host);
  hotas.reset();
  sc.world.tgpPower(sc.me.id, true);
  const done = new Set<string>();
  const run = (sec: number, stop: () => boolean = () => false) => {
    for (let i = 0; i < sec * 30 && !stop(); i++) {
      sc.world.step(1 / 30); j.step(); hotas.step(1 / 30);
      // The page samples the checklist every tick.
      stepsDone(lesson, snap(), done);
    }
  };
  const wait = (s: JtacController['state']) => { run(120, () => !j.busy && j.state === s); expect(j.state).toBe(s); };
  const act = (a: JtacAction) => { expect(j.act(a)).toBe(true); };
  const snap = (): CasSnap => casSnap({ sc, jtac: j, aim: a10cAim(sc, hotas.spiSource), menuOpen: false, cardPassed: false, impacts: {}, milestones: hotas.milestones });
  return { sc, j, hotas, run, wait, act, snap, done };
}

function steerAtTarget(sc: CasScenario) {
  sc.me.heading = sc.me.cmd.heading = (bearingDeg(sc.me.pos, sc.target) * Math.PI) / 180;
}

/** Run the lesson checklist as the page does: steps complete in order, each once. */
function stepsDone(lesson: CasLessonId, s: CasSnap, done: Set<string>): Set<string> {
  for (const st of lessonsFor('a10c')[lesson].steps) {
    if (done.has(st.id)) continue;
    if (!st.check(s)) break;
    done.add(st.id);
  }
  return done;
}

describe('A-10C II scenario and brief', () => {
  it('spawns the A-10C II with a pod loadout and briefs the laser with code 1688', () => {
    const { sc } = setup('jtac-laser');
    expect(sc.me.type).toBe('a10c');
    expect(sc.me.ag!.tgp).not.toBeNull();
    expect(sc.me.ag!.stores.gbu12).toBe(2);
    const nl = makeNineLine(sc, 'laser');
    expect(nl.laserCode).toBe(1688);
    expect(lineText(nl, 'mark')).toBe('Laser, code 1688');
    expect(nl.remarks).toContain('Laser code 1688');
    expect(nl.remarks[0]).toMatch(/GBU-12/);
  });

  it('keeps the Su-25T on smoke and its own lesson list', () => {
    expect(markFor('su25t', 'sortie')).toBe('wp');
    expect(lessonOrder('su25t')).toEqual(CAS_LESSON_ORDER);
    expect(lessonsFor('su25t')).toBe(LESSONS);
    expect(buildCasScenario('talk-on').me.type).toBe('su25t');
    expect(lessonOrder('a10c')).toEqual(A10C_LESSON_ORDER);
    expect(progressKey('digital', 'a10c')).toBe('cas:digital:a10c');
    expect(A10C_LESSON_ORDER.every(id => lessonsFor('a10c')[id].steps.length > 0)).toBe(true);
    // The Su-25T texts are untouched; the A-10C II texts drop the Shkval.
    expect(LESSONS['talk-on'].steps[3]!.text).toMatch(/Shkval/);
    expect(lessonsFor('a10c')['talk-on'].steps[3]!.text).not.toMatch(/Shkval/);
  });
});

describe('JTAC laser hand-off', () => {
  it('Laser On lases the target with its code, Shift moves the spot, Terminate ends it', () => {
    const { sc, j, wait, act } = setup('jtac-laser');
    j.state = 'await-ip';
    expect(j.allowed()).not.toContain('laser-on');
    act('ip-inbound'); wait('inbound');
    expect(j.allowed()).toContain('laser-on');
    const menu = j.menu().find(n => n.fkey === 4)!.children![0]!.children!;
    expect(menu.find(n => n.action === 'laser-on')!.disabled).toBeFalsy();
    act('laser-on'); wait('lasing');
    expect(j.calls.at(-1)!.text).toBe('Lasing, code 1688.');
    const m = sc.world.marks.get(j.laserId!)!;
    expect(m).toMatchObject({ type: 'laser', code: 1688, followUnitId: sc.targets[0], ownerId: sc.jtac, alive: true });
    act('shift'); wait('lasing');
    expect(j.laserId).toBe(m.id);
    expect(m.followUnitId).toBe(sc.targets[1]);
    const t2 = sc.world.groundUnits.get(sc.targets[1]!)!.pos;
    expect(Math.hypot(m.pos.x - t2.x, m.pos.z - t2.z)).toBeLessThan(1);
    act('terminate'); wait('inbound');
    expect(m.alive).toBe(false);
    expect(j.laserId).toBeNull();
    // Laser On again after Terminate.
    act('laser-on'); wait('lasing');
    act('spot'); wait('talk-on');
    expect(j.allowed()).toContain('in');
  });

  it('the Su-25T flow never offers Laser On', () => {
    const sc = buildCasScenario('talk-on');
    const j = new JtacController(sc.world, sc, makeNineLine(sc), { aim: () => ({ kind: 'none' }) });
    j.state = 'inbound';
    expect(j.allowed()).not.toContain('laser-on');
  });
});

describe('digital 9-line', () => {
  it('readback → Standby for data → NEW TASKING → WILCO → cleared to engage → Attack Complete', () => {
    const { j, wait, act, run } = setup('digital');
    j.state = 'readback';
    act('readback');
    run(30, () => !!j.tasking);
    const calls = j.calls.filter(c => c.from === 'jtac');
    expect(calls.at(-1)).toMatchObject({ text: 'Standby for data.', verified: true });
    expect(j.state).toBe('data');
    expect(j.tasking).toMatchObject({ state: 'new', newShown: true });
    expect(j.tasking!.lines[6]!.value).toBe('None');
    // Coordinates only: nothing to call until WILCO; the menu shows Attack Complete, disabled.
    const items = j.menu().find(n => n.fkey === 4)!.children![0]!.children!;
    expect(items.find(n => n.action === 'attack-complete')!.disabled).toBe(true);
    j.clearNewTasking();
    expect(j.tasking!.newShown).toBe(false);
    expect(j.wilco()).toBe(true);
    expect(j.wilco()).toBe(false);
    wait('cleared');
    expect(j.calls.at(-1)!.text).toBe('Hawg 1, cleared to engage.');
    expect(j.allowed()).toContain('attack-complete');
    act('attack-complete'); run(5);
    expect(j.attacks).toBe(1);
    expect(j.state).toBe('cleared');
  });

  it('CNTCO removes the triangle and the trainer JTAC sends the data again', () => {
    const { j, act, run } = setup('digital');
    j.state = 'readback';
    act('readback'); run(30, () => !!j.tasking);
    expect(j.cntco()).toBe(true);
    expect(j.tasking!.state).toBe('cntco');
    run(10, () => j.tasking!.state === 'new');
    expect(j.tasking!.state).toBe('new');
  });

  it('hooks the triangle on the TAD and makes it the SPI with a long TMS press only', () => {
    const { sc, j, hotas, act, run } = setup('digital');
    j.state = 'readback';
    act('readback'); run(30, () => !!j.tasking);
    j.wilco();
    // Coolie Left Long: the TAD becomes the SOI only after 1 s.
    hotas.press('coolieL'); hotas.step(LONG_PRESS_S / 2);
    expect(hotas.soi).toBe('hud');
    hotas.step(LONG_PRESS_S); hotas.release('coolieL');
    expect(hotas.soi).toBe('tad');
    const tk = j.tasking!;
    hotas.cursor = { x: tk.pos.x + 150, z: tk.pos.z };
    hotas.tap('tmsF');
    expect(hotas.hooked).toBe('tasking');
    // A short press on TMS Forward does not set the SPI.
    hotas.press('tmsF'); hotas.step(0.3); hotas.release('tmsF');
    expect(sc.me.ag!.spi).toBeNull();
    hotas.press('tmsF'); hotas.step(LONG_PRESS_S + 0.1); hotas.release('tmsF');
    expect(sc.me.ag!.spi!.x).toBeCloseTo(tk.pos.x);
    expect(hotas.spiSource).toBe('tasking');
    expect([...hotas.milestones]).toEqual(expect.arrayContaining(['hook-tasking', 'spi-tasking']));
    // China Hat Forward Long: the pod looks at the SPI.
    hotas.tap('coolieR', true);
    hotas.tap('chF', true);
    expect(Math.hypot(sc.me.ag!.tgp!.aim.x - tk.pos.x, sc.me.ag!.tgp!.aim.z - tk.pos.z)).toBeLessThan(1);
    expect(hotas.milestones.has('slave')).toBe(true);
    // The triangle is coordinates: no clearance from it alone.
    expect(a10cAim(sc, hotas.spiSource).kind).toBe('none');
  });

  it('times long presses on the wall clock when the host has one, whatever the frame rate', () => {
    // A 1-2 fps browser: the page caps the sim dt at 0.1 s, so 1.2 s of real hold is one step(0.1).
    let clock = 100;
    const { hotas } = setup('digital', { now: () => clock });
    hotas.press('coolieR'); clock += 1.2; hotas.step(0.1);
    expect(hotas.soi).toBe('tgp');
    hotas.release('coolieR');
    // Coolie Right Long: the TGP stays the right page and becomes the SOI (Short would cycle to the MAV page).
    expect(hotas.rightPage).toBe('tgp');
    expect(hotas.soi).toBe('tgp');
    // Released before any step saw the threshold: the release still gives the Long action.
    hotas.setSoi('hud');
    hotas.press('coolieR'); clock += 1.2; hotas.release('coolieR');
    expect(hotas.rightPage).toBe('tgp');
    expect(hotas.soi).toBe('tgp');
    // China Hat Forward Long slaves once: from step, not again on release.
    hotas.press('chF'); hotas.step(0.1); expect(hotas.slaveCount).toBe(0);
    clock += 1.2; hotas.step(0.1); expect(hotas.slaveCount).toBe(1);
    clock += 0.5; hotas.step(0.1); hotas.release('chF');
    expect(hotas.slaveCount).toBe(1);
    // A 0.3 s press is Short even with a long sim step in between.
    hotas.press('coolieR'); clock += 0.3; hotas.step(LONG_PRESS_S + 0.5); hotas.release('coolieR');
    expect(hotas.rightPage).toBe('mav');
    expect(hotas.slaveCount).toBe(1);
  });

  it('drops a held switch when the window loses focus, with no Short or Long action', () => {
    let clock = 100;
    const { hotas } = setup('digital', { now: () => clock });
    hotas.press('coolieR'); clock += 0.4; hotas.step(0.1);
    hotas.cancel('coolieR');
    expect([hotas.rightPage, hotas.soi]).toEqual(['tgp', 'hud']);
    // Back in the window an hour later: the key-up of the old press does nothing either.
    clock += 3600; hotas.release('coolieR'); hotas.step(0.1);
    expect([hotas.rightPage, hotas.soi]).toEqual(['tgp', 'hud']);
  });

  it('times long presses on the summed sim dt without a host clock', () => {
    const { hotas } = setup('digital');
    hotas.press('coolieR'); hotas.step(0.1); hotas.release('coolieR');
    expect(hotas.rightPage).toBe('mav');
    hotas.press('chF'); hotas.step(LONG_PRESS_S); hotas.release('chF');
    expect(hotas.slaveCount).toBe(1);
  });

  it('waits for WILCO after the voice readback in Sortie', () => {
    const { j, act, wait, snap, done } = setup('sortie');
    j.state = 'readback';
    act('readback'); wait('await-ip');
    expect([...stepsDone('sortie', snap(), done)]).toEqual(['checkin']);
    j.wilco();
    expect([...stepsDone('sortie', snap(), done)]).toEqual(['checkin', 'wilco']);
  });

  it('completes the digital lesson steps from sim snapshots and kills a tank with a GBU-12 on the own laser', () => {
    const { sc, j, hotas, act, run, snap, done } = setup('digital');
    const w = sc.world, id = sc.me.id;
    j.state = 'readback';
    hotas.setMaster('CCRP');
    w.selectAgWeapon(id, 'gbu12');
    act('readback'); run(30, () => !!j.tasking);
    stepsDone('digital', snap(), done);
    expect([...done]).toEqual(['readback']);
    j.wilco(); run(3);
    hotas.tap('coolieL', true);
    hotas.cursor = { ...j.tasking!.pos };
    hotas.tap('tmsF'); hotas.tap('tmsF', true);
    hotas.tap('coolieR', true); hotas.tap('chF', true);
    const tank = w.groundUnits.get(sc.targets[1]!)!;
    w.tgpPointAt(id, tank.pos);
    hotas.tap('tmsF');
    expect(sc.me.ag!.tgp!.track).toBe('point');
    hotas.tap('tmsF', true);
    run(0.2);
    stepsDone('digital', snap(), done);
    expect([...done]).toEqual(['readback', 'wilco', 'hook', 'spi', 'slave', 'track', 'spi-tgp']);
    expect(j.state).toBe('cleared');
    steerAtTarget(sc);
    run(90, () => w.canAgLaunch(id).ok);
    expect(w.canAgLaunch(id).reason).toBe('');
    hotas.tap('coolieU');
    expect(hotas.releaseWeapon()).toBe(true);
    hotas.setLaserHeld(true);
    run(60, () => ![...w.agWeapons.values()].some(x => x.alive));
    hotas.setLaserHeld(false); run(0.1);
    expect(tank.alive).toBe(false);
    act('attack-complete'); run(4);
    stepsDone('digital', snap(), done);
    expect(done.size).toBe(lessonsFor('a10c').digital.steps.length);
    expect(j.violations).toEqual([]);
  });
});

describe('A-10C II e2e: JTAC lases, LSS finds the spot, GBU-12 kills the target', () => {
  it('flies the jtac-laser lesson with the checklist and clearance', () => {
    const { sc, j, hotas, wait, act, run, snap, done } = setup('jtac-laser');
    const w = sc.world, id = sc.me.id;
    // Past the brief: the digital 9-line accepted, its triangle is the SPI (as the page starts the lesson).
    j.state = 'await-ip';
    j.presetTasking();
    sc.me.ag!.spi = w.groundUnits.get(sc.targets[1]!)!.pos.clone().set(j.tasking!.pos.x, sc.groundM, j.tasking!.pos.z);
    hotas.spiSource = 'tasking';
    hotas.setMaster('CCRP');
    w.selectAgWeapon(id, 'gbu12');
    steerAtTarget(sc);

    act('ip-inbound'); wait('inbound');
    act('laser-on'); wait('lasing');
    hotas.tap('coolieR', true);
    hotas.tap('chF', true);
    hotas.toggleLss();
    expect(sc.me.ag!.tgp!.lss).toBe('search');
    run(5, () => sc.me.ag!.tgp!.lss === 'track');
    expect(sc.me.ag!.tgp!.lss).toBe('track');
    const spot = w.marks.get(j.laserId!)!;
    expect(sc.me.ag!.tgp!.aim.distanceTo(spot.pos)).toBeLessThan(1);
    act('spot'); wait('talk-on');
    hotas.tap('tmsF', true);
    expect(hotas.spiSource).toBe('tgp');
    expect(a10cAim(sc, hotas.spiSource)).toEqual({ kind: 'target', unitId: sc.targets[0] });
    act('in'); wait('cleared');
    expect(j.calls.at(-1)).toMatchObject({ text: 'Hawg 1, cleared hot.', verified: true });
    run(60, () => w.canAgLaunch(id).ok);
    expect(w.canAgLaunch(id).ok).toBe(true);
    hotas.tap('coolieU');
    expect(hotas.releaseWeapon()).toBe(true);
    const target = w.groundUnits.get(sc.targets[0]!)!;
    run(60, () => !target.alive);
    expect(target.alive).toBe(false);
    run(1);
    // The JTAC stops lasing a destroyed vehicle.
    expect(spot.alive).toBe(false);
    expect(j.laserId).toBeNull();
    // NO LSR for 1 s, then the LSS searches again.
    run(2);
    expect(sc.me.ag!.tgp!.lss).toBe('search');
    act('off'); run(5);
    stepsDone('jtac-laser', snap(), done);
    expect(done.size).toBe(lessonsFor('a10c')['jtac-laser'].steps.length);
    expect(j.violations).toEqual([]);
    expect([...j.releases.values()].every(r => r.cleared)).toBe(true);
    expect(j.calls.at(-1)!.text).toMatch(/Good hits, 1 of 3 destroyed\. Cleared re-attack/);
  });
});

describe('A-10C II held CCRP release (M p. 455-459)', () => {
  /** GBU-12 or Mk-82 selected, CCRP, the first target as the pod SPI, the jet 10 km out and pointed at it. */
  function ccrpRun(weapon: 'gbu12' | 'mk82') {
    const t = setup('jtac-laser');
    const { sc, hotas } = t, w = sc.world, id = sc.me.id;
    if (weapon === 'mk82') sc.me.ag!.stores.mk82 = 2;
    w.selectAgWeapon(id, weapon);
    const tank = w.groundUnits.get(sc.targets[0]!)!;
    const brg = Math.atan2(tank.pos.x - sc.me.pos.x, -(tank.pos.z - sc.me.pos.z));
    sc.me.pos.x = tank.pos.x - Math.sin(brg) * 10000; sc.me.pos.z = tank.pos.z + Math.cos(brg) * 10000;
    sc.me.heading = sc.me.cmd.heading = brg;
    hotas.setSoi('tgp');
    w.tgpPointAt(id, tank.pos);
    hotas.tap('tmsF'); hotas.tap('tmsF', true);
    expect(hotas.spiSource).toBe('tgp');
    hotas.setMaster('CCRP');
    t.run(0.2);
    const released = () => [...w.agWeapons.values()].filter(x => x.type === weapon).length;
    return { ...t, w, released };
  }

  it.each(['gbu12', 'mk82'] as const)('drops the %s by itself when the cue reaches the reticle, not on the press', weapon => {
    const { hotas, run, released } = ccrpRun(weapon);
    const before = hotas.solution()!;
    expect(before.ttrS).toBeGreaterThan(2);
    expect(hotas.pressRelease()).toBe(true);
    expect(hotas.holding).toBe(true);
    run(0.5);
    expect(released()).toBe(0);
    let ttrAtDrop = Infinity;
    run(120, () => { const s = hotas.solution(); if (!hotas.holding) return true; ttrAtDrop = s?.ttrS ?? ttrAtDrop; return false; });
    expect(hotas.holding).toBe(false);
    expect(released()).toBe(1);
    expect(ttrAtDrop).toBeLessThan(0.1);
  });

  it('cancels the release when weapon release is let go before the cue', () => {
    const { hotas, run, released } = ccrpRun('gbu12');
    hotas.pressRelease();
    run(1);
    hotas.letGoRelease();
    expect(hotas.holding).toBe(false);
    run(60);
    expect(released()).toBe(0);
  });

  it('holds without dropping while the steering is outside the tolerance, then ends at the passed release point', () => {
    const { sc, hotas, run, released } = ccrpRun('mk82');
    sc.me.heading = sc.me.cmd.heading = sc.me.heading + (10 * Math.PI) / 180;
    run(0.5);
    expect(hotas.solution()!.inCircle).toBe(false);
    hotas.pressRelease();
    run(120, () => !hotas.holding);
    expect(hotas.holding).toBe(false);
    expect(released()).toBe(0);
  });

  it('keeps the gun in GUNS: DMS Left / Right there cycles gunsights (research §5), so the trigger never drops a bomb', () => {
    const { sc, hotas, w } = ccrpRun('mk82');
    hotas.setSoi('hud');
    hotas.setMaster('GUNS');
    expect(sc.me.ag!.selected).toBe('gau8');
    hotas.tap('dmsR');
    hotas.tap('dmsL');
    expect(sc.me.ag!.selected).toBe('gau8');
    hotas.gun();
    expect([...w.agWeapons.values()].every(x => x.type === 'gau8')).toBe(true);
    hotas.setMaster('CCIP');
    hotas.tap('dmsR');
    expect(sc.me.ag!.selected).not.toBe('gau8');
  });

  it('fires a held gun trigger at the same rate whatever the frame rate', () => {
    const rounds = (fps: number) => {
      const { sc, hotas } = setup('jtac-laser');
      hotas.setMaster('GUNS');
      const before = sc.me.ag!.stores.gau8!;
      hotas.setTrigger(true);
      for (let i = 0; i < fps; i++) { sc.world.step(1 / fps); hotas.step(1 / fps); }
      hotas.setTrigger(false);
      hotas.step(0.5);
      return before - sc.me.ag!.stores.gau8!;
    };
    expect(rounds(30)).toBe(1 + GUN_ROUNDS_PER_S);
    expect(rounds(144)).toBe(1 + GUN_ROUNDS_PER_S);
  });

  it('still releases rockets and CCIP bombs on the press', () => {
    const { sc, hotas, w, released } = ccrpRun('mk82');
    hotas.setMaster('CCIP');
    expect(hotas.pressRelease()).toBe(true);
    expect(hotas.holding).toBe(false);
    expect(released()).toBe(1);
    expect(w.canAgLaunch(sc.me.id).weapon).toBe('mk82');
  });
});

describe('A-10C II markpoints (docs/research/a10c-cdu.md §4)', () => {
  it('marks the TGP crosshair with TMS Right Short, letters in order', () => {
    const { sc, hotas } = setup('jtac-laser');
    const tank = sc.world.groundUnits.get(sc.targets[0]!)!;
    hotas.setSoi('tgp');
    sc.world.tgpPointAt(sc.me.id, tank.pos);
    LOG.length = 0;
    hotas.tap('tmsR');
    hotas.tap('tmsR');
    expect(hotas.marks.map(m => m.letter)).toEqual(['A', 'B']);
    expect(Math.hypot(hotas.marks[0]!.x - tank.pos.x, hotas.marks[0]!.z - tank.pos.z)).toBeLessThan(1);
    expect(LOG).toContain('MARK A');
  });

  it('marks overhead with CDU MK and overwrites A with the 26th mark', () => {
    const { sc, hotas } = setup('jtac-laser');
    for (let i = 0; i < 25; i++) hotas.markOverhead();
    expect(hotas.marks.map(m => m.letter).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXY');
    sc.me.pos.x += 500;
    const a = hotas.markOverhead();
    expect(a.letter).toBe('A');
    expect(hotas.marks).toHaveLength(25);
    expect(hotas.marks.filter(m => m.letter === 'A')).toEqual([{ letter: 'A', x: sc.me.pos.x, z: sc.me.pos.z }]);
  });

  it('marks the TAD cursor, but not from the HUD (no HUD TDC)', () => {
    const { hotas } = setup('jtac-laser');
    hotas.setSoi('hud');
    hotas.tap('tmsR');
    expect(hotas.marks).toHaveLength(0);
    hotas.setSoi('tad');
    hotas.tap('tmsR');
    expect(hotas.marks).toEqual([{ letter: 'A', x: hotas.cursor.x, z: hotas.cursor.z }]);
  });

  it('makes Z at each store release, replacing the last Z, but not with the gun', () => {
    const { sc, hotas, run } = setup('jtac-laser');
    sc.me.ag!.stores.mk82 = 2;
    sc.world.selectAgWeapon(sc.me.id, 'mk82');
    hotas.setMaster('CCIP');
    expect(hotas.pressRelease()).toBe(true);
    const z1 = hotas.marks.find(m => m.letter === 'Z')!;
    expect(z1).toBeDefined();
    run(2);
    hotas.pressRelease();
    expect(hotas.marks.filter(m => m.letter === 'Z')).toHaveLength(1);
    expect(hotas.marks.find(m => m.letter === 'Z')).not.toEqual(z1);
    hotas.setMaster('GUNS');
    const before = hotas.marks.find(m => m.letter === 'Z');
    hotas.gun();
    expect(hotas.marks.find(m => m.letter === 'Z')).toBe(before);
  });

  it('hooks a mark on the TAD and makes it the SPI with TMS Forward Long', () => {
    const { sc, hotas } = setup('jtac-laser');
    hotas.setSoi('tad');
    hotas.cursor = { x: sc.me.pos.x + 3000, z: sc.me.pos.z - 3000 };
    hotas.tap('tmsR');
    hotas.cursor = { x: hotas.cursor.x + 20, z: hotas.cursor.z };
    expect(hotas.hook()).toBe(true);
    expect(hotas.hooked).toBe('mark');
    expect(hotas.hookedMark).toBe('A');
    hotas.tap('tmsF', true);
    const spi = hotas.spiXZ(), m = hotas.marks[0]!;
    expect(Math.hypot(spi.x - m.x, spi.z - m.z)).toBeLessThan(1);
  });
});

describe('A-10C II HOTAS hooks for the CDU (docs/research/a10c-cdu.md §3-4)', () => {
  /** The hotas with `marked` / `steer` recorded, as the cockpit passes them. */
  function hooked(withSteer = true) {
    const sc = buildCasScenario('jtac-laser', 11, { jet: 'a10c' });
    const marked: Markpoint[] = [], steps: (1 | -1)[] = [];
    const host: HotasHost = {
      world: () => sc.world, me: () => sc.me, jtac: () => null, steerpoint: () => sc.ip, targets: () => sc.targets,
      friendlies: () => [], log: () => {}, canFire: () => true,
      marked: m => { marked.push(m); },
      ...(withSteer ? { steer: (d: 1 | -1) => { steps.push(d); } } : {}),
    };
    const hotas = new A10cHotas(host);
    hotas.reset();
    sc.world.tgpPower(sc.me.id, true);
    return { sc, hotas, marked, steps };
  }

  it('passes every new mark to the host: TMS Right, CDU MK and the weapon release Z', () => {
    const { sc, hotas, marked } = hooked();
    hotas.setSoi('tgp');
    hotas.tap('tmsR');
    hotas.markOverhead();
    sc.me.ag!.stores.mk82 = 1;
    sc.world.selectAgWeapon(sc.me.id, 'mk82');
    hotas.setMaster('CCIP');
    expect(hotas.pressRelease()).toBe(true);
    expect(marked.map(m => m.letter)).toEqual(['A', 'B', 'Z']);
    expect(marked).toEqual(hotas.marks);
  });

  it('steps the steerpoint with DMS Forward / Aft only with the HUD as SOI', () => {
    const { hotas, steps } = hooked();
    hotas.setSoi('hud');
    hotas.tap('dmsF');
    hotas.tap('dmsA');
    hotas.press('dmsF'); hotas.release('dmsF');
    expect(steps).toEqual([1, -1, 1]);
    const scale = hotas.tadScaleNm;
    hotas.setSoi('tad');
    hotas.tap('dmsF');
    expect(steps).toHaveLength(3);
    expect(hotas.tadScaleNm).toBeLessThan(scale);
  });

  it('keeps DMS Forward / Aft with the HUD SOI a no-op without a CDU (Targeting pod page)', () => {
    const { sc, hotas, steps } = hooked(false);
    hotas.setSoi('hud');
    const before = { scale: hotas.tadScaleNm, zoom: sc.me.ag!.tgp!.zoom, spi: hotas.spiXZ() };
    hotas.tap('dmsF');
    hotas.tap('dmsA');
    expect(steps).toEqual([]);
    expect({ scale: hotas.tadScaleNm, zoom: sc.me.ag!.tgp!.zoom, spi: hotas.spiXZ() }).toEqual(before);
  });

  it('a mark made the steerpoint through the CDU becomes the SPI (M p.563), as the cockpit wires it', () => {
    const sc = buildCasScenario('jtac-laser', 11, { jet: 'a10c' });
    let cdu!: A10cCdu;
    const host: HotasHost = {
      world: () => sc.world, me: () => sc.me, jtac: () => null, targets: () => sc.targets, friendlies: () => [],
      steerpoint: () => { const sp = cdu.steerpoint(); return { x: sp.x, z: sp.z, name: sp.id }; },
      log: () => {}, canFire: () => true, marked: m => cdu.onMark(m), steer: d => cdu.steer(d),
    };
    const hotas = new A10cHotas(host);
    cdu = new A10cCdu({
      groundHeightM: (x, z) => sc.world.groundHeight(x, z), marks: () => hotas.marks, log: () => {},
      steerChanged: sp => { if (sp.kind === 'mark') hotas.spiToSteerpoint(); },
    }, { init: { x: sc.me.pos.x, z: sc.me.pos.z }, plan: [{ id: sc.ip.name, ...sc.ip }, { id: sc.egress.name, ...sc.egress }] });
    hotas.reset();
    sc.world.tgpPower(sc.me.id, true);
    expect(hotas.spiXZ()).toMatchObject({ x: sc.ip.x, z: sc.ip.z, name: sc.ip.name });
    // Mark a tank with the pod, then make the pod the SPI somewhere else.
    const tank = sc.world.groundUnits.get(sc.targets[0]!)!;
    hotas.setSoi('tgp');
    sc.world.tgpPointAt(sc.me.id, tank.pos);
    hotas.tap('tmsR');
    expect(cdu.lines()[1]).toBe('MARK A');
    sc.world.tgpPointAt(sc.me.id, { x: tank.pos.x + 800, z: tank.pos.z });
    hotas.tap('tmsF', true);
    expect(hotas.spiSource).toBe('tgp');
    // A waypoint steerpoint leaves the SPI alone.
    hotas.setSoi('hud');
    hotas.tap('dmsF');
    expect(cdu.steerpoint().id).toBe(sc.egress.name);
    expect(hotas.spiSource).toBe('tgp');
    // STEER PT MARK, DMS Forward: mark A is the steerpoint and the SPI.
    cdu.setDial('MARK');
    hotas.tap('dmsF');
    expect(cdu.steerpoint()).toMatchObject({ kind: 'mark', letter: 'A' });
    expect(hotas.spiSource).toBe('steer');
    expect(sc.me.ag!.spi).toBeNull();
    const spi = hotas.spiXZ(), m = hotas.marks[0]!;
    expect(Math.hypot(spi.x - m.x, spi.z - m.z)).toBeLessThan(1e-6);
  });
});
