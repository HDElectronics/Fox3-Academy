import { describe, it, expect, vi } from 'vitest';
import { Mixer, spatial } from './mixer';

class Param {
  value = 0;
  setTargetAtTime(value: number) { this.value = value; }
}
class Node {
  gain = new Param(); frequency = new Param(); pan = new Param(); playbackRate = new Param();
  threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  connect(node: Node) { return node; }
  disconnect() {}
}
class Source extends Node {
  buffer = ''; when = 0; stopped = false; onended?: () => void;
  start(t: number) { this.when = t; }
  stop() { this.stopped = true; }
}
class Context {
  currentTime = 10; destination = new Node(); sources: Source[] = [];
  createGain = () => new Node(); createBiquadFilter = this.createGain; createStereoPanner = this.createGain; createDynamicsCompressor = this.createGain;
  createBufferSource() { const s = new Source(); this.sources.push(s); return s; }
  close = vi.fn();
}
const ctor = Context as unknown as new () => AudioContext;
const ear = { eye: { x: 0, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 } };
function setup() {
  const load = vi.fn(async (key: string) => key as unknown as AudioBuffer);
  const mixer = new Mixer(load);
  mixer.listener = ear;
  const graph = mixer.unlock(ctor)!;
  const ctx = graph.ctx as unknown as Context;
  return { mixer, load, ctx, graph, started: () => ctx.sources.map(s => s.buffer) };
}

describe('lesson sound', () => {
  it('pans in camera space, attenuates and filters, caps delay and skips inaudible events', async () => {
    const { mixer, ctx, load } = setup();
    const near = { x: -340, y: 0, z: 0 }, far = { ...near, x: 4200 };
    const a = spatial(ear, near), b = spatial(ear, far);
    expect(a.pan).toBeLessThan(0); expect(b.pan).toBeGreaterThan(0);
    expect(b.hz).toBeLessThan(a.hz); expect(b.gain).toBeLessThan(a.gain);
    for (const at of [near, far, { ...far, x: 31000 }]) mixer.play('launch', { at });
    await Promise.resolve();
    expect(ctx.sources.map(s => s.when)).toEqual([11, 13]); expect(load).toHaveBeenCalledTimes(1);
  });
  it('never loads before a gesture or while muted; stops delayed arrivals and ignores late decodes on unmount', async () => {
    const load = vi.fn(async () => ({} as AudioBuffer)), m = new Mixer(load);
    m.play('eject'); m.configure({ muted: true }); expect(m.unlock(ctor)).toBeUndefined(); m.play('flare');
    expect(load).not.toHaveBeenCalled(); m.configure({ muted: false });
    const ctx = m.unlock(ctor)!.ctx as unknown as Context;
    m.listener = ear; m.play('launch', { at: { x: 3000, y: 0, z: 0 } }); await Promise.resolve();
    m.configure({ muted: true }); expect(ctx.sources[0].stopped).toBe(true);
    m.configure({ muted: false }); m.play('gear'); m.dispose(); await Promise.resolve();
    expect(ctx.sources).toHaveLength(1); expect(ctx.close).toHaveBeenCalledOnce();
  });
  it('keeps one changing loop and drops the quietest, then oldest effect under load', async () => {
    const { mixer, ctx } = setup();
    mixer.play('engine'); mixer.play('engine', { rate: 1.2 });
    for (let i = 0; i < 23; i++) mixer.play('gun', { gain: i === 3 ? .1 : .5 });
    await Promise.resolve(); mixer.play('gun'); mixer.play('gun'); await Promise.resolve();
    expect(ctx.sources.filter(s => !s.stopped)).toHaveLength(24);
    expect(ctx.sources[0].playbackRate.value).toBe(1.2);
    expect(ctx.sources[4].stopped && ctx.sources[1].stopped).toBe(true);
  });
  it('silences hidden and paused frames and thins fast playback', async () => {
    const { mixer, started } = setup();
    mixer.visibility(true); mixer.play('switch'); mixer.visibility(false);
    mixer.time(0); mixer.play('flare'); mixer.time(2); mixer.play('wind'); mixer.play('gun'); mixer.play('gun');
    await Promise.resolve(); expect(started()).toEqual(['gun']);
  });
  it('keeps one completion cue through replay startup but stops it on pause', async () => {
    const { mixer, ctx, started } = setup();
    mixer.play('wind'); mixer.done(); mixer.done();
    mixer.time(4); mixer.reset('scene'); await Promise.resolve();
    expect(started()).toEqual(['done']);
    mixer.time(0); expect(ctx.sources[0].stopped).toBe(true);
  });
  it('serializes calls, skips stale words and lets an abort replace the queue', async () => {
    const { mixer, started, ctx, graph } = setup();
    let valid = true;
    mixer.radio(['mark-east', 'mark-150']); mixer.radio(['hot-hawg'], () => valid); mixer.radio([]);
    await Promise.resolve(); expect(started()).toEqual(['v-mark-east']);
    ctx.sources[0].onended!(); valid = false; await Promise.resolve(); ctx.sources[1].onended!(); await Promise.resolve();
    expect(started()).toEqual(['v-mark-east', 'v-mark-150', 'radio']);
    mixer.radio(['copy']); mixer.radio(['abort-heading'], () => true, true); await Promise.resolve();
    expect(ctx.sources[2].stopped).toBe(true); expect(started().at(-1)).toBe('v-abort-heading');
    const ducked = graph.bed.gain.value;
    ctx.sources[3].onended!(); await Promise.resolve(); expect(started()).toHaveLength(4);
    expect(graph.bed.gain.value).toBeGreaterThan(ducked);
  });
});
