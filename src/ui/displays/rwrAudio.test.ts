/** RWR tones: they follow the contacts, and stop when the page's clock or the page itself does. */
import { describe, expect, it } from 'vitest';
import type { RwrContact } from '../../sim/types';
import { RwrAudio } from './rwrAudio';

class FakeParam {
  value = 0;
  setTargetAtTime(v: number) { this.value = v; }
  setValueAtTime(v: number) { this.value = v; }
  linearRampToValueAtTime(v: number) { this.value = v; }
  cancelScheduledValues() {}
}
class FakeNode { connect(n: FakeNode) { return n; } disconnect() {} }
class FakeGain extends FakeNode { gain = new FakeParam(); }
class FakeOsc extends FakeNode { type = 'sine'; frequency = new FakeParam(); onended: (() => void) | null = null; start() {} stop() {} }
class FakeCtx {
  state = 'running'; currentTime = 0; closed = false; destination = new FakeNode();
  gains: FakeGain[] = []; oscs: FakeOsc[] = [];
  constructor() { made.push(this); }
  createGain() { const g = new FakeGain(); this.gains.push(g); return g; }
  createOscillator() { const o = new FakeOsc(); this.oscs.push(o); return o; }
  createBiquadFilter() { return Object.assign(new FakeNode(), { type: '', frequency: new FakeParam() }); }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.closed = true; }
}
const made: FakeCtx[] = [];
const contact = (patch: Partial<RwrContact> = {}): RwrContact => ({
  emitterId: 'b1', emitterType: 'f15c', state: 'launch', bearing: 0, elevation: 0, strength: 0.8, firstSeen: 0, lastSeen: 1, ...patch,
});

async function setup() {
  made.length = 0;
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const audio = new RwrAudio({ rwr: 'alr56c', volume: 0.2, ctor: FakeCtx as unknown as new () => AudioContext, doc });
  await audio.start();
  const ctx = made[0]!, [master, amp] = ctx.gains as [FakeGain, FakeGain];
  /** What reaches the speakers: the running tone through the master volume. */
  return { doc, audio, ctx, master, level: () => master.gain.value * amp.gain.value, setHidden: (h: boolean) => { doc.hidden = h; doc.dispatchEvent(new Event('visibilitychange')); } };
}

describe('RwrAudio', () => {
  it('sounds the launch tone while the fight runs', async () => {
    const { audio, level } = await setup();
    expect(level()).toBe(0);
    audio.update([contact()], 1);
    expect(level()).toBeGreaterThan(0);
    audio.update([], 2);
    expect(level()).toBe(0);
  });

  it('goes silent on hold although the contacts still say launch, and picks the tone up again', async () => {
    const { audio, level } = await setup();
    audio.update([contact()], 1);
    audio.hold(true);
    expect(level()).toBe(0);
    audio.update([contact()], 1); // the page keeps feeding frames while paused
    expect(level()).toBe(0);
    audio.setVolume(0.5);
    expect(level()).toBe(0);
    audio.hold(false);
    audio.update([contact()], 1);
    expect(level()).toBeGreaterThan(0);
  });

  it('never chirps on hold, for a new search radar either', async () => {
    const { audio, ctx } = await setup();
    const before = ctx.oscs.length;
    audio.hold(true);
    audio.update([contact({ state: 'search' })], 1);
    expect(ctx.oscs.length).toBe(before);
    audio.hold(false);
    audio.update([contact({ state: 'search' })], 1.1);
    expect(ctx.oscs.length).toBe(before + 1);
  });

  it('goes silent when the tab is hidden, when no frame runs any more', async () => {
    const { audio, level, setHidden } = await setup();
    audio.update([contact({ state: 'lock' })], 1);
    setHidden(true);
    expect(level()).toBe(0);
    setHidden(false);
    expect(level()).toBe(0);
    audio.update([contact({ state: 'lock' })], 1);
    expect(level()).toBeGreaterThan(0);
  });

  it('stays on hold through a hidden tab, and lets go of the page on dispose', async () => {
    const { audio, ctx, level, setHidden } = await setup();
    audio.update([contact()], 1);
    audio.hold(true);
    setHidden(true); setHidden(false);
    audio.update([contact()], 1);
    expect(level()).toBe(0);
    audio.dispose();
    expect(ctx.closed).toBe(true);
    expect(() => setHidden(true)).not.toThrow();
  });
});
