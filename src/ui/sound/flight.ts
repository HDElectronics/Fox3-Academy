import type { AircraftId, AgWeaponId } from '../../data/types';
import type { Aircraft, RecordFrame, SimEvent } from '../../sim/types';
import type { World } from '../../sim/world';
import { sound, spatial, type Effect, type Point } from './mixer';

interface Camera { position: Point; matrixWorld: { elements: ArrayLike<number> } }
const point = ([x, y, z]: number[]) => ({ x, y, z });
const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Stage positions are km; a few page-local views use metres. */
export function listen(camera?: Camera | null, scale = 1000) {
  if (!camera) { sound.listener = undefined; return; }
  const { x, y, z } = camera.position, m = camera.matrixWorld.elements;
  sound.listener = { eye: { x: x * scale, y: y * scale, z: z * scale }, right: { x: m[0], y: m[1], z: m[2] } };
}
export const distance = (at: Point) => spatial(sound.listener, at).distance;
export function blast(at: Point, gain = .7) {
  sound.play(distance(at) < 1500 ? 'blast-near' : 'blast-far', { at, gain });
}
export function fire(at?: Point) {
  sound.play('fire', { at, gain: at ? .8 * clamp((2500 - distance(at)) / 1500) : 0 });
}
const fan = (jet: AircraftId) => jet === 'su25t' || jet === 'a10c';
const light = (jet: AircraftId) => ['f16c', 'jf17', 'm2000c'].includes(jet);
const gun = (jet: AircraftId) => jet === 'a10c' ? 'gun-gau8' : jet.startsWith('f') ? 'gun' : 'gun-single';
function release(store: AgWeaponId): Effect {
  switch (store) {
    case 's8': case 's13': case 'apkws': return 'rockets';
    case 'gun25t': return 'gun-single';
    case 'gau8': return 'gun-gau8';
    case 'vikhr': case 'agm65d': case 'agm65h': case 'agm65l': return 'launch';
    case 'kh25ml': case 'kh29l': case 'kh29t': case 'kh58': return 'eject';
    default: return 'release';
  }
}

export class Engine {
  private key?: Effect;
  private lit = false;
  update(jet: AircraftId, at: Point, speed: number, burner = false, cockpit = false, throttle = clamp(speed / 340), idle = false) {
    const key = idle ? 'engine-idle' : cockpit ? 'engine' : fan(jet) ? 'engine-fan' : light(jet) ? 'engine' : 'engine-heavy';
    if (this.key && this.key !== key) sound.play(this.key, { gain: 0 });
    this.key = key;
    const rate = (.82 + .29 * throttle) * (jet === 'su25t' ? .91 : 1);
    sound.play(key, { at, rate, gain: .35 + .42 * throttle });
    sound.play('wind', { at, gain: .64 * clamp(speed / 300), rate: .78 + .42 * clamp(speed / 380) });
    const gain = cockpit ? .32 : .63;
    if (!this.lit && burner) sound.play('burner-on', { at, gain });
    this.lit = burner;
    sound.play('burner', { at, gain: burner ? gain : 0, rate });
  }
  stop() {
    if (this.key) sound.play(this.key, { gain: 0 });
    this.key = undefined; this.lit = false;
    sound.play('wind', { gain: 0 }); sound.play('burner', { gain: 0 });
  }
}

type Locate = (id: string) => Point | undefined;
/** Read each World event once, including after the bounded log drops its oldest block. */
export class FlightSound {
  private engine = new Engine();
  private source?: object;
  private last?: SimEvent;
  private cursor = 0;
  private stamp = new Map<string, number>();
  private ended = new Set<string>();
  private frame = 0;
  private time = -1;

  private begin(source: object) {
    sound.reset('scene'); this.source = source; this.last = undefined; this.frame = this.cursor = 0;
    this.stamp.clear(); this.ended.clear(); this.engine = new Engine();
  }
  private due(id: string, t: number, gap: number) {
    if (t - (this.stamp.get(id) ?? -Infinity) < gap) return false;
    this.stamp.set(id, t); return true;
  }
  private event(e: SimEvent, me: string, locate: Locate, jet: (id: string) => AircraftId | undefined) {
    switch (e.type) {
      case 'launch': {
        const at = locate(e.shooterId);
        if (at) sound.play(['aim9m', 'aim9x', 'pl5e', 'magic2', 'r73'].includes(e.missile) ? 'launch' : 'eject', { at });
        break;
      }
      case 'cm': {
        const at = locate(e.ownerId);
        if (at && this.due(e.ownerId + e.what, e.t, .25)) sound.play(e.what, { at, gain: .7 });
        break;
      }
      case 'sam': {
        const at = locate(e.siteId);
        if (at && e.what === 'launch') sound.play('sam-launch', { at });
        break;
      }
      case 'gun': case 'tracer': {
        if (e.type === 'gun' && e.what !== 'burst') break;
        const at = locate(e.shooterId), type = jet(e.shooterId);
        if (type && at && this.due('gun' + e.shooterId, e.t, .48)) sound.play(gun(type), { at, gain: .7 });
        break;
      }
      case 'gun-hit': case 'hit': case 'kill': {
        if (this.ended.has(e.targetId)) break;
        const fatal = e.type !== 'gun-hit' || e.damage >= 1;
        if (fatal) this.ended.add(e.targetId);
        const at = locate(e.targetId);
        if (!at || (!fatal && !this.due('damage' + e.targetId, e.t, .55))) break;
        if (e.targetId === me) sound.play('hit-own', { gain: fatal ? .8 : .32 });
        else if (fatal) blast(at);
        else sound.play('hit-own', { at, gain: .23 });
        break;
      }
      case 'miss': {
        const at = locate(e.missileId);
        if (at && distance(at) < 1500 && e.reason !== 'target-dead') sound.play('flyby', { at, rate: 1.3, gain: .5 });
        break;
      }
      case 'ag-launch': {
        const at = locate(e.shooterId), key = release(e.weapon);
        if (at && this.due(e.shooterId + key, e.t, key.startsWith('gun') ? .48 : key === 'rockets' ? .35 : .06))
          sound.play(key, { at, rate: key === 'launch' ? .91 : 1, gain: .8 });
        break;
      }
      case 'ag-impact': {
        const key = release(e.weapon), small = key.startsWith('gun');
        if (small && !e.killed.length) break;
        if (this.due('impact' + key, e.t, .22)) blast(point(e.pos), key === 'rockets' ? .38 : .7);
        break;
      }
    }
  }

  live(w: World, me: Aircraft, camera: Camera | null, speed: number, cockpit = false, aaa?: string, finished = false) {
    if (this.source !== w) this.begin(w);
    sound.time(speed); listen(camera);
    const events = w.events;
    if (this.last && events[this.cursor - 1] !== this.last) this.cursor = events.lastIndexOf(this.last) + 1;
    const start = this.cursor;
    this.cursor = events.length; this.last = events.at(-1);
    if (!sound.audible) return;
    const locate: Locate = id => (w.aircraft.get(id) ?? w.missiles.get(id) ?? w.samSites.get(id) ?? w.samMissiles.get(id) ?? w.groundUnits.get(id))?.pos;
    for (let i = start; i < events.length; i++) this.event(events[i], me.id, locate, id => w.aircraft.get(id)?.type);
    if (finished) { this.finish(); return; }
    if (aaa && this.due(aaa, w.t, .8)) sound.play('gun-aaa', { at: locate(aaa) });
    const throttle = me.cmd.bfm?.throttle;
    if (me.cmd.bfm) sound.play('buffet', { at: me.pos, gain: me.alive && me.cmd.bfm.speedbrake ? .7 : 0 });
    if (me.alive) this.engine.update(me.type, me.pos, me.vel.length(), me.burner, cockpit,
      throttle === 'idle' ? .16 : throttle === 'mil' ? .8 : throttle === 'ab' ? 1 : clamp(.55 + (me.cmd.speed - me.vel.length()) / 100));
    else this.engine.stop();
    let nearest: Point | undefined;
    for (const u of w.groundUnits.values()) if (!u.alive && (!nearest || distance(u.pos) < distance(nearest))) nearest = u.pos;
    fire(nearest);
  }

  /** Called only for forward playback. A jump establishes a fresh cursor without playing the skipped interval. */
  replay(frames: readonly RecordFrame[], events: readonly SimEvent[], me: string, camera: Camera | null | undefined,
    from: number, to: number, speed: number) {
    if (this.source !== frames || this.time !== from) {
      this.begin(frames);
      while (this.cursor < events.length && events[this.cursor].t < from) this.cursor++;
    }
    this.time = to; sound.time(speed); listen(camera);
    while (this.frame + 1 < frames.length && frames[this.frame + 1].t <= to) this.frame++;
    const f = frames[this.frame];
    if (!f) return;
    const aircraft = (id: string) => f.aircraft.find(a => a.id === id);
    const locate: Locate = id => {
      const p = (aircraft(id) ?? f.missiles.find(m => m.id === id) ?? f.sams?.find(s => s.id === id)
        ?? f.samMissiles?.find(s => s.id === id) ?? f.groundUnits?.find(u => u.id === id))?.pos;
      return p && point(p);
    };
    const eye = locate(me);
    if (!camera && eye) sound.listener = { eye, right: { x: 1, y: 0, z: 0 } };
    while (this.cursor < events.length && events[this.cursor].t <= to) {
      const e = events[this.cursor++];
      // Up to 4× single sounds still tell what happens (the mixer thins them); the engine bed is for real time only.
      if (speed <= 4 && sound.audible) this.event(e, me, locate, id => aircraft(id)?.type);
    }
    const a = aircraft(me), prev = frames[this.frame - 1] ?? frames[1], b = prev?.aircraft.find(x => x.id === me);
    if (speed === 1 && a?.alive && b && prev.t !== f.t) {
      const v = Math.hypot(...a.pos.map((x, i) => x - b.pos[i])) / Math.abs(f.t - prev.t);
      this.engine.update(a.type, point(a.pos), v, a.burner);
    } else this.engine.stop();
  }

  finish() { this.engine.stop(); sound.play('buffet', { gain: 0 }); fire(); }
}
