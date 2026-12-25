/**
 * [OWNER: page-defense] The drill coach: what to do now and why, from one DrillRunner (pure, no DOM). It asks for
 * chaff (`chaff`, which also lights the button) only while a bundle can work, so the debrief never blames a pilot for
 * doing what it said. defense.test.ts flies every drill in every jet on these lines alone.
 */
import { AIRCRAFT } from '../../data/aircraft';
import { MISSILES } from '../../data/missiles';
import { fmtRange, fmtSpeed } from '../../app/format';
import { D2R } from '../../sim/math';
import { splitAlternatives } from '../../ui/keys';
import type { Tone } from '../../ui/panels';
import { DRILLS, cueText, drillGoal, sttLaunchWarns } from './drills';
import { aspectDeg, chaffOdds, chaffRange, radarGate, seekerGate, sttMemory, threatRef } from './gates';
import type { DrillRunner } from './runner';
import { MOVE_KEYS, steerKeys } from '../sortie/keys';

export interface CoachLine {
  text: string; why: string; tone: Tone | null;
  /** Drop chaff now. */
  chaff: boolean;
  /** Fly this move now (the page rings its buttons). */
  move: 'notch' | 'drag' | null;
}
const NOTCH = `${MOVE_KEYS['notch-l']} or ${MOVE_KEYS['notch-r']}`;

export function coachNow(run: DrillRunner, paused = false): CoachLine {
  const say = (text: string, why = '', tone: Tone | null = null, chaff = false, move: CoachLine['move'] = null): CoachLine => ({ text, why, tone, chaff, move });
  const steer = steerKeys(run.ac), trim = `Trim with ${splitAlternatives(steer.left)[0]} / ${splitAlternatives(steer.right)[0]}`;
  const { me, shooter, world, setup, units, metrics: mt } = run;
  const m = run.missile();
  const rg = radarGate(world, shooter, me), sg = seekerGate(world, m, me);
  const name = MISSILES[setup.threat].name;
  const sh = AIRCRAFT[setup.shooter].short;
  const sarh = m ? m.guidance === 'sarh' || (m.phoenixLaunchMode === 'pd-stt' && m.guidance === 'ballistic') : MISSILES[setup.threat].seeker === 'sarh';
  const spd = (mps: number) => fmtSpeed(mps, units);
  const man = run.pilot.man;
  const notching = man === 'notch-l' || man === 'notch-r';
  /** Still turning toward the maneuver heading (more than 12° to go)? */
  const turning = Math.abs(((me.cmd.heading - me.heading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 12 * D2R;

  if (run.phase === 'setup') return say(`Press Start. ${cueText(setup.drill)}`, drillGoal(setup));
  if (run.phase === 'end') {
    const why = run.result?.why ?? '';
    return mt.result === 'miss' ? say('Defeated. Read the debrief, then retry or take the next drill.', why, 'ok')
      : mt.result === 'hit' ? say('Hit. Read the debrief and try again.', why, 'warning')
        : say('No shot this time.', mt.noShot ?? '', 'caution');
  }
  if (!me.alive) return say('Hit.', '', 'warning');
  if (paused) return say('Paused. Press P to continue.', '', 'dim');
  const locked = shooter.alive && shooter.radar.mode === 'stt' && shooter.radar.stt.targetId === me.id;
  if (!m) {
    if (!run.unlocked) return say(locked ? 'He has you locked. Hold hot: the drill starts at the launch.' : `Hold hot. The ${sh} is closing to ${fmtRange(setup.range, units)} to shoot.`, 'Watch your RWR: search first, then lock. A lock means a shot may be coming.');
    return say(locked ? 'He has you locked: a shot may be coming. You may beam him now.' : 'He is searching. Defend when you judge it right.', 'In the free drill your controls are live from the start.');
  }
  if (!run.unlocked) {
    const d = DRILLS[setup.drill];
    if (d.cue === 'pitbull') {
      return say(run.unlockAt !== null ? `Heads-down: ${Math.max(0, run.unlockAt - world.t).toFixed(1)} s until you look up.`
        : run.drill.method === 'tws' ? 'Silence: a TWS shot gives no warning. Hold hot and watch the RWR.'
          : sttLaunchWarns(setup.threat, setup.shooter) ? 'Lock and launch warning: the missile is coming. This drill starts at the spike: hold hot.'
            : 'He holds a lock, and here no launch warning. Hold hot until the spike.',
      d.delayS > 0 ? 'This drill makes you react late on purpose.' : 'The drill starts when its seeker goes active: pitbull.');
    }
    return say('Stand by.');
  }
  if (!m.alive) return say('Stand by for the debrief.', '', mt.result === 'miss' ? 'ok' : 'warning');
  if (m.guidance === 'ballistic') return say(`The missile is dumb. Stay low; you can turn back hot (${MOVE_KEYS.hot}).`, sarh ? 'Without his illumination a SARH missile flies ballistic and ignores chaff.' : 'It has lost guidance and flies ballistic.', 'ok');
  if (setup.drill === 'drag' || man === 'drag') {
    const ref = threatRef('auto', shooter, m);
    const asp = ref ? aspectDeg(me, ref.pos) : 0;
    if (man !== 'drag') return say(`Turn cold now: press ${MOVE_KEYS.drag}. Full burner, descend.`, `A long ${name} shot runs out of energy chasing you. Every second hot gives it range back.`, 'warning', false, 'drag');
    if (asp < 150) return say('Keep turning: put him at your 6 o\'clock.', 'Any angle off your tail lets it cut the corner.', 'caution');
    return say('Hold it cold: full burner, keep descending.', `It has to cover your run as well as the gap.${m.timeToImpact !== null ? ` Time to impact ${Math.round(m.timeToImpact)} s: growing is good.` : ''}`, 'hi');
  }
  if (sarh) {
    if (!notching) return say(`Beam his radar now: press ${NOTCH}, then descend.`, `The ${name} rides his lock. Put the ${sh} at 3 or 9 o'clock so your radial speed drops inside his ${spd(rg.gate)} gate.`, 'warning', false, 'notch');
    if (!rg.applies) return say('Get below him: his radar needs ground behind you to lose you.', `The ${AIRCRAFT[setup.shooter].radar.name} only loses you in look-down.`, 'caution');
    if (!rg.inGate && turning) return say('Keep the turn going: the beam is still ahead of you.', `You show him ${spd(Math.abs(rg.radial))}; his gate is ±${spd(rg.gate)}. Turns are slow up high.`, 'caution');
    if (!rg.inGate) return say(`${trim}: the needle is outside his gate.`, `You show him ${spd(Math.abs(rg.radial))}; his gate is ±${spd(rg.gate)}.`, 'caution');
    if (!locked) return say('His lock broke. Hold the beam a moment longer.', 'The missile still flies on memory, then goes dumb. Turn in now and he can lock you again.', 'ok');
    const lost = shooter.radar.stt.lostFor, mem = sttMemory(shooter);
    // Chaff works on a seeker, not on his radar (gates.ts): against a semi-active shot the lock is the target.
    return say(`Hold the needle in the gate: his lock breaks in ${Math.max(0, mem - lost).toFixed(1)} s.`, `His radar flies on memory for ${mem} s, then drops you and the missile goes dumb. Here chaff does not break his lock: the notch does.`, 'hi');
  }
  if (m.guidance !== 'active') {
    return notching
      ? say('Holding his radar in the notch: his track coasts and the missile flies on a stale point.', 'When it goes active, beam the missile itself.', 'hi')
      : say('Missile on datalink. Notch his radar, or drag if you have the range.', `It goes active about ${fmtRange((MISSILES[setup.threat].pitbullKm ?? 15) * 1000, units)} from you.`, 'caution');
  }
  if (!notching) return say(`Spike. Beam the missile: press ${NOTCH} and get low.`, `The ${name} seeker is on you. Put it at 3 or 9 o'clock; chaff comes once the needle is in the gate.`, 'warning', false, 'notch');
  const works = chaffOdds(world, m, me) > 0;
  if (!sg.inGate && turning) return say('Keep the turn going: the beam is still ahead of you.', `You show it ${spd(Math.abs(sg.radial))}; its gate is ±${spd(sg.gate)} now.`, 'caution');
  if (!sg.lookDown) return say('You are above the missile: descend below it.', 'Looking up, its notch is less than half as wide. You need ground behind you.', 'caution');
  if (!sg.inGate) return say(`${trim}: the needle is outside its gate.`, `You show it ${spd(Math.abs(sg.radial))}; its gate is ±${spd(sg.gate)} now.`, 'caution');
  if (m.seekerOn === null) return say(works ? 'It lost you. Stay in the beam and keep dropping chaff.' : 'It lost you. Stay in the beam.', 'Leave the gate while it can still see you and it finds you again.', 'ok', works);
  if (m.seekerOn !== me.id) return say('It took your chaff. Hold the beam.', 'The seeker is on a chaff cloud and flies on to it.', 'ok');
  if (works) return say('In the gate. Chaff now, about one a second.', `Each bundle is a roll against its chaff factor (${MISSILES[setup.threat].chaffSusceptibility}).`, 'hi', true);
  return say('Hold the beam.', `Chaff counts once the missile is inside ${fmtRange(chaffRange(m), units)}; it is ${fmtRange(sg.range, units, 1)} out.`, 'hi');
}
