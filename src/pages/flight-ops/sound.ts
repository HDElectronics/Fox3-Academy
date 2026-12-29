import type { FlightOpsState } from '../../sim/flightOps/types';
import { SHOOTER_DELAY_S } from '../../sim/flightOps/launch';
import { distance, Engine } from '../../ui/sound/flight';
import { sound } from '../../ui/sound/mixer';
import { recordings } from '../../ui/sound/radio';

function configuration(s: FlightOpsState) {
  return {
    gear: s.gearDown, flaps: s.flapIndex, touchdown: !!s.touchdown, wire: s.trap?.wire != null,
    crash: s.phase === 'crashed', contacts: s.aar?.contacts.length ?? 0,
    calls: s.lso?.calls.length ?? 0, tankerCalls: s.aar?.calls.length ?? 0,
    cat: s.launch?.kind === 'catapult' && s.launch.saluteT !== undefined && s.t >= s.launch.saluteT + SHOOTER_DELAY_S - 1.25,
  };
}

export class OpsSound {
  private engine = new Engine();
  private previous?: ReturnType<typeof configuration>;
  private pass = false;

  reset(s: FlightOpsState) {
    sound.reset(); this.engine = new Engine(); this.pass = false; this.previous = configuration(s);
  }

  update(s: FlightOpsState, camera: string, finished: boolean) {
    const now = configuration(s), before = this.previous ?? now, at = s.pos;
    this.previous = now;
    if (before.gear !== now.gear) sound.play('gear', { at });
    if (before.flaps !== now.flaps) sound.play('flaps', { at });
    if (!before.cat && now.cat) sound.play('catapult', { at });
    if (!before.touchdown && now.touchdown && !now.crash) sound.play('touchdown', { at });
    if (!before.wire && now.wire) sound.play('trap', { at });
    if (!before.crash && now.crash) sound.play(s.ship && at.y < 1 ? 'splash' : 'crash', { at });
    if (now.contacts > before.contacts) sound.play('probe', { at });
    for (const c of s.lso?.calls.slice(before.calls) ?? []) {
      const urgent = c.kind === 'waveoff' || c.kind === 'bolter';
      sound.radio(recordings(c.text, 'lso') ?? [], () => urgent ||
        (s.lso?.calls.at(-1) === c && s.t - c.t < 2 && !s.touchdown && !s.lso.waveoff), urgent);
    }
    for (const c of s.aar?.calls.slice(before.tankerCalls) ?? []) sound.radio([], () => s.t - c.t < 2);
    const running = !finished && !now.crash;
    if (running) this.engine.update(s.aircraft, at, s.speed, s.afterburner, camera === 'cockpit', s.throttle,
      s.phase !== 'air' && s.throttle < .24);
    else this.engine.stop();
    const near = (camera === 'tower' || camera === 'side') && distance(at) < 220 && s.speed > 60;
    if (near && !this.pass && running) sound.play('flyby', { at, gain: .45 });
    this.pass = near;
    sound.play('buffet', { at, gain: running ? s.speedbrakePos * Math.min(1, s.speed / 180) : 0 });
    const deck = s.ship && { x: s.ship.x, y: 0, z: s.ship.z };
    sound.play('deck', { at: deck, gain: running && deck ? Math.max(0, 1 - distance(deck) / 850) : 0 });
    if (s.aar) {
      const tanker = s.aar.tankerPos;
      sound.play(s.aar.tanker === 'kc130' ? 'engine-prop' : 'engine-fan', {
        at: tanker, rate: .93, gain: running ? .58 * Math.max(0, 1 - distance(tanker) / 600) : 0,
      });
    }
  }
}
