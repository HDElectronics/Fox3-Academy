import { afterEach, expect, it, vi } from 'vitest';
import { World } from '../../sim/world';
import { FlightSound } from './flight';
import { sound } from './mixer';
import type { SimEvent } from '../../sim/types';

afterEach(() => { vi.restoreAllMocks(); sound.dispose(); });
function setup() {
  const world = new World(1);
  const me = world.spawnAircraft({ type: 'f15c', controller: 'player', side: 'blue', pos: { x: 0, y: 300, z: 0 }, speed: 200, heading: 0 });
  const enemy = world.spawnAircraft({ type: 'su27', controller: 'script', side: 'red', pos: { x: 0, y: 300, z: 500 }, speed: 200, heading: 0 });
  const audio = new FlightSound();
  vi.spyOn(sound, 'audible', 'get').mockReturnValue(true);
  const play = vi.spyOn(sound, 'play');
  return { world, me, enemy, audio, keys: () => play.mock.calls.map(x => x[0]) };
}
it('plays one explosion for a hit and kill even across frames, and one burst for many tracers', () => {
  const { world, me, enemy, audio, keys } = setup();
  const frame = () => audio.live(world, me, null, 1);
  world.emit({ type: 'gun', t: 0, shooterId: me.id, what: 'burst' });
  world.emit({ type: 'tracer', t: .05, shooterId: me.id, pos: [0, 300, 0], vel: [0, 0, 0] });
  world.emit({ type: 'hit', t: .2, missileId: 'm', targetId: enemy.id }); frame();
  world.emit({ type: 'kill', t: .2, by: me.id, targetId: enemy.id }); frame(); frame();
  expect(keys().filter(k => k === 'blast-near' || k === 'gun')).toEqual(['gun', 'blast-near']);
});
it('plays events crossed up to 4×, skips seeks and faster playback, then replays them on a new pass', () => {
  const { world, me, audio, keys } = setup();
  world.step(.2);
  const events: SimEvent[] = [0, 2, 4].map(t => ({ t, type: 'cm', ownerId: me.id, what: 'chaff' }));
  const play = (a: number, b: number, speed = 1) => audio.replay(world.recording, events, me.id, null, a, b, speed);
  play(0, .1); play(.1, .2); play(3, 3.5); play(3.5, 5, 4); play(0, .1); play(.1, 5, 8);
  expect(keys().filter(k => k === 'chaff')).toHaveLength(3);
});
