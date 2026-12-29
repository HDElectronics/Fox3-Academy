import { beforeEach, describe, expect, it, vi } from 'vitest';
import { graphicsChoice, graphicsLevel, onGraphicsLevel, setAutoLevel, setGraphicsChoice, SlowWatch, weakCard } from './graphics';

describe('graphics level', () => {
  beforeEach(() => { setGraphicsChoice('auto'); setAutoLevel('high'); });

  it('follows the choice, and Auto follows the machine', () => {
    expect([graphicsChoice(), graphicsLevel()]).toEqual(['auto', 'high']);
    setAutoLevel('low'); expect(graphicsLevel()).toBe('low');
    setGraphicsChoice('high'); expect(graphicsLevel()).toBe('high');
    setAutoLevel('high'); setGraphicsChoice('low'); expect(graphicsLevel()).toBe('low');
  });

  it('tells listeners only when the level in force changes', () => {
    const fn = vi.fn(), off = onGraphicsLevel(fn);
    setGraphicsChoice('high'); expect(fn).not.toHaveBeenCalled();
    setAutoLevel('low'); expect(fn).not.toHaveBeenCalled();
    setGraphicsChoice('auto'); expect(fn.mock.calls).toEqual([['low']]);
    off(); setGraphicsChoice('high'); expect(fn).toHaveBeenCalledTimes(1);
  });

  it('starts weak or missing graphics cards on Low', () => {
    for (const n of ['Google SwiftShader', 'llvmpipe (LLVM 17)', 'Microsoft Basic Render Driver', 'ANGLE (Intel, Intel(R) UHD Graphics 620)', 'Mali-G78', 'NVIDIA GeForce GT 1030', 'AMD Radeon HD 7700']) expect(weakCard(n), n).toBe(true);
    for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Ti)', 'AMD Radeon RX 6600', 'Apple M2', 'ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics)', 'NVIDIA GeForce GTX 1060', '']) expect(weakCard(n), n).toBe(false);
  });

  it('steps down after four slow seconds in a row, once, and never for a hitch or while loading', () => {
    const run = (w: SlowWatch, fps: number, s: number) => { let told = 0; for (let i = 0; i < fps * s; i++) if (w.frame(1 / fps)) told++; return told; };
    const w = new SlowWatch();
    expect(run(w, 25, 4)).toBe(0);                       // loading
    expect(run(w, 25, 3) + run(w, 60, 2)).toBe(0);       // three slow seconds, then fine
    expect(w.frame(0.4)).toBe(false);                    // hidden tab
    expect(run(w, 25, 6)).toBe(1);
    expect(run(w, 25, 6)).toBe(0);
  });
});
