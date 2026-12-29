import effects from '../../assets/sound/sounds.json';
import type voices from '../../assets/sound/voice.json';

export type Effect = keyof typeof effects;
export type Recording = keyof typeof voices;
type Clip = Effect | `v-${Recording}`;
export interface Point { x: number; y: number; z: number }
export interface Listener { eye: Point; right: Point }
export interface PlayOptions { at?: Point; gain?: number; rate?: number }
export interface Levels { muted: boolean; master: number; effects: number; radio: number }
const defaults: Levels = { muted: false, master: .8, effects: .8, radio: .9 };
const storageKey = 'fox3.sound';
// Only URLs in the web bundle. Vite substitutes data URLs in the offline build.
const urls = import.meta.glob<string>('../../assets/sound/*.mp3', { eager: true, query: '?url', import: 'default' });
const clamp = (v: number) => Math.min(1, Math.max(0, v));
function levels(): Levels {
  const result = { ...defaults };
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? '{}');
    result.muted = saved.muted === true;
    for (const k of ['master', 'effects', 'radio'] as const) if (Number.isFinite(saved[k])) result[k] = clamp(saved[k]);
  } catch { /* storage may be disabled */ }
  return result;
}

export function spatial(listener?: Listener, at?: Point) {
  if (!listener || !at) return { distance: 0, gain: 1, pan: 0, delay: 0, hz: 20000 };
  const { eye, right } = listener;
  const x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z;
  const distance = Math.hypot(x, y, z);
  return {
    distance, gain: clamp((30000 - distance) / 5000) / (1 + distance / 2400),
    pan: .85 * (x * right.x + y * right.y + z * right.z) / Math.max(distance, 20),
    delay: Math.min(distance / 340, 3), hz: 850 + 19150 / (1 + distance / 800),
  };
}

/** Remove MP3 padding. Starting after the overlap makes the wrap contiguous with the head of the file. */
export function seamless(ctx: AudioContext, input: AudioBuffer): AudioBuffer {
  const sr = input.sampleRate, trim = Math.round(.06 * sr), fade = Math.round(.25 * sr);
  const length = input.length - 2 * trim - fade;
  const output = ctx.createBuffer(1, length, sr), dst = output.getChannelData(0), src = input.getChannelData(0);
  dst.set(src.subarray(trim + fade, trim + fade + length));
  for (let i = 0; i < fade; i++) {
    const a = i / (fade - 1) * Math.PI / 2;
    dst[length - fade + i] = dst[length - fade + i] * Math.cos(a) + src[trim + i] * Math.sin(a);
  }
  return output;
}

type Call = { keys: Clip[]; valid: () => boolean };
interface Voice {
  key: Clip; loop: boolean; call?: Call; level: number; rate: number; pan: number; hz: number;
  nodes?: { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode };
}
type Loader = (key: Clip, ctx: AudioContext, signal: AbortSignal) => Promise<AudioBuffer>;
async function load(key: Clip, ctx: AudioContext, signal: AbortSignal) {
  const response = await fetch(urls[`../../assets/sound/${key}.mp3`], { signal });
  if (!response.ok) throw new Error(key);
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  return effects[key as Effect]?.loop ? seamless(ctx, buffer) : buffer;
}

/** One mounted lesson owns the graph, including pending decodes and delayed arrivals. */
export class Mixer {
  readonly levels = levels();
  private graph?: { ctx: AudioContext; master: GainNode; fx: GainNode; bed: GainNode; radio: GainNode; abort: AbortController };
  private buffers = new Map<Clip, Promise<AudioBuffer>>();
  private active = new Set<Voice>();
  private queue: Call[] = [];
  private speaking?: Voice;
  private tones = new Set<object>();
  private speed = 1;
  private hidden = false;
  private lastFast = -Infinity;
  private lastDone = -Infinity;
  private lastSwitch = -Infinity;
  private seed = 8251;
  listener?: Listener;

  constructor(private readonly loader: Loader = load) {}

  /** Only called on a lesson gesture or explicit tone switch. */
  unlock(ctor = window.AudioContext, tone = false) {
    if (!ctor || this.hidden || (!tone && (this.levels.muted || !this.levels.master))) return;
    if (!this.graph) {
      const ctx = new ctor(), master = ctx.createGain(), fx = ctx.createGain(), bed = ctx.createGain(), radio = ctx.createGain();
      // Many hits at once must not clip: a gentle limiter ahead of the speakers.
      const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -8; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = .003; limit.release.value = .2;
      master.connect(limit).connect(ctx.destination); fx.connect(master); bed.connect(fx); radio.connect(master);
      this.graph = { ctx, master, fx, bed, radio, abort: new AbortController() };
      this.mix();
    }
    if (this.graph.ctx.state === 'suspended') void this.graph.ctx.resume().catch(() => {});
    return this.graph;
  }

  configure(change: Partial<Levels>) {
    Object.assign(this.levels, change);
    try { window.localStorage.setItem(storageKey, JSON.stringify(this.levels)); } catch { /* session only */ }
    if (this.silent) this.reset();
    else {
      if (!this.levels.radio) this.clearRadio();
      if (!this.levels.effects) for (const v of this.active) if (!v.call) this.stop(v);
    }
    this.mix();
  }

  private get silent() { return this.hidden || this.speed <= 0 || this.levels.muted || !this.levels.master; }
  get audible() { return !!this.graph && !this.silent; }
  private mix() {
    const g = this.graph;
    if (!g) return;
    g.master.gain.value = this.silent ? 0 : this.levels.master;
    g.radio.gain.value = this.levels.radio;
    const duck = !!this.speaking || this.tones.size > 0;
    g.fx.gain.setTargetAtTime(this.levels.effects * (duck ? .65 : 1.1), g.ctx.currentTime, .035);
    g.bed.gain.setTargetAtTime(duck ? .5 : .9, g.ctx.currentTime, .08);
  }

  tone(owner: object, on: boolean) {
    if (this.tones.has(owner) === on) return;
    if (on) this.tones.add(owner); else this.tones.delete(owner);
    this.mix();
  }

  visibility(hidden: boolean) {
    this.hidden = hidden;
    if (hidden) this.reset();
    this.mix();
  }

  time(speed: number) {
    if (speed === this.speed) return;
    if (speed <= 0) this.reset();
    else if (speed >= 2 && this.speed < 2) this.reset('scene');
    this.speed = speed;
    this.mix();
  }

  /** Several objectives can latch in a single tick. Give them one quiet acknowledgement. */
  done() {
    if (!this.audible || this.graph!.ctx.currentTime - this.lastDone < .55) return;
    this.lastDone = this.graph!.ctx.currentTime;
    this.play('done', { gain: .52 });
  }

  switchClick() {
    if (!this.audible || this.graph!.ctx.currentTime - this.lastSwitch < .07) return;
    this.lastSwitch = this.graph!.ctx.currentTime;
    this.play('switch', { gain: .54 });
  }

  play(key: Effect, options: PlayOptions = {}) {
    const g = this.graph;
    if (!g || this.silent || !this.levels.effects) return;
    const loop = effects[key].loop;
    if (this.speed >= 2 && (loop || g.ctx.currentTime - this.lastFast < .6)) return;
    const { at, gain = 1, rate = 1 } = options;
    const { gain: scale, pan, hz, delay } = spatial(this.listener, at);
    const level = scale * gain * 10 ** (effects[key].gainDb / 20);
    if (loop) {
      const v = [...this.active].find(v => v.loop && v.key === key);
      if (v) {
        if (level < .001) this.stop(v, true);
        else { Object.assign(v, { level, rate, pan, hz }); this.adjust(v); }
        return;
      }
    }
    if (level < .001) return;
    if (this.speed >= 2) this.lastFast = g.ctx.currentTime;
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    const pitch = loop ? rate : rate * (.975 + .05 * this.seed / 4294967296);
    this.start({ key, loop, level, rate: pitch, pan, hz }, loop ? 0 : delay);
  }

  radio(keys: readonly Recording[], valid = () => true, urgent = false) {
    if (!this.audible || !this.levels.radio || this.speed >= 2) return;
    if (urgent) this.clearRadio();
    this.queue.push({ keys: keys.length ? keys.map(k => `v-${k}` as const) : ['radio'], valid });
    this.next();
  }

  private next() {
    if (this.speaking) return;
    while (this.queue.length) {
      const call = this.queue[0];
      const key = call.keys.shift();
      if (!key || !call.valid()) { this.queue.shift(); continue; }
      this.speaking = { key, loop: false, call, level: key === 'radio' ? .31 : 1, rate: 1, pan: 0, hz: 20000 };
      this.start(this.speaking, 0);
      break;
    }
    this.mix();
  }

  private clearRadio() {
    this.queue.length = 0;
    if (this.speaking) this.stop(this.speaking);
  }

  private start(v: Voice, delay: number) {
    const g = this.graph!;
    if (this.active.size >= 24) {
      // Set order breaks ties in favour of retiring older voices. Keep the bed and radio.
      let victim: Voice | undefined;
      for (const old of this.active) if (!old.call && !old.loop && (!victim || old.level < victim.level)) victim = old;
      if (!victim || (!v.loop && !v.call && victim.level > v.level)) return;
      this.stop(victim);
    }
    this.active.add(v);
    const ctx = g.ctx, at = ctx.currentTime + delay;
    let buffer = this.buffers.get(v.key);
    if (!buffer) {
      buffer = this.loader(v.key, ctx, g.abort.signal);
      this.buffers.set(v.key, buffer);
    }
    void buffer.then(data => {
      if (!this.active.has(v)) return;
      if (v.call && !v.call.valid()) { this.stop(v); return; }
      const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
      v.nodes = { source, gain, filter, pan };
      source.buffer = data; source.loop = v.loop; source.playbackRate.value = v.rate;
      filter.type = 'lowpass'; filter.frequency.value = v.hz; pan.pan.value = v.pan;
      gain.gain.value = v.loop ? 0 : v.level;
      source.connect(filter).connect(pan).connect(gain).connect(v.call ? g.radio : v.loop ? g.bed : g.fx);
      if (v.loop) this.adjust(v);
      source.onended = () => this.stop(v);
      source.start(Math.max(ctx.currentTime, at));
    }).catch(() => this.stop(v)); // A missing file must never block the queue or the lesson.
  }

  private adjust(v: Voice) {
    const n = v.nodes;
    if (!n) return;
    const t = this.graph!.ctx.currentTime;
    n.gain.gain.setTargetAtTime(v.level, t, .1);
    n.source.playbackRate.setTargetAtTime(v.rate, t, .12);
    n.filter.frequency.setTargetAtTime(v.hz, t, .1);
    n.pan.pan.setTargetAtTime(v.pan, t, .08);
  }

  private stop(v: Voice, fade = false) {
    if (!this.active.delete(v)) return;
    const n = v.nodes;
    if (n) {
      const t = this.graph!.ctx.currentTime;
      const disconnect = () => { n.source.disconnect(); n.filter.disconnect(); n.pan.disconnect(); n.gain.disconnect(); };
      n.source.onended = fade ? disconnect : null;
      if (fade) n.gain.gain.setTargetAtTime(0, t, .035);
      n.source.stop(t + (fade ? .18 : 0));
      if (!fade) disconnect();
    }
    if (this.speaking === v) { this.speaking = undefined; this.next(); }
  }

  /** A new scene can begin on the same click as a lesson completion. Keep that acknowledgement. */
  reset(scope: 'all' | 'scene' = 'all') {
    this.clearRadio();
    for (const v of this.active) {
      if (scope === 'scene' && (v.key === 'done' || v.key === 'switch')) continue;
      this.stop(v);
    }
    this.lastFast = -Infinity;
  }

  dispose() {
    this.reset();
    this.graph?.abort.abort();
    void this.graph?.ctx.close();
    this.lastDone = this.lastSwitch = -Infinity;
    this.graph = undefined;
    this.listener = undefined;
    this.tones.clear(); this.buffers.clear(); this.speed = 1; this.hidden = false;
  }
}

export const sound = new Mixer();
