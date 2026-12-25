import { describe, expect, it } from 'vitest';
import { W_CLOUD, W_CLOUD_PATTERN } from './atmosphere';
import { CLOUD_STEPS, CLOUD_THICK_KM, cloudFrag, CloudGovernor, startCloudLevel } from './clouds';
import { slabFaces } from './environment';

/** Feed `seconds` of frames at `fps`. */
const run = (g: CloudGovernor, fps: number, seconds: number) => { for (let t = 0; t < seconds; t += 1 / fps) g.frame(1 / fps); return g.level; };

describe('CloudGovernor', () => {
  it('leaves the clouds alone at 60 and at 45 frames a second', () => {
    expect(run(new CloudGovernor(2), 60, 60)).toBe(2);
    expect(run(new CloudGovernor(2), 45, 60)).toBe(2);
  });

  it('steps down once, then to the flat sheet, when the picture stays slow', () => {
    const g = new CloudGovernor(2);
    expect(run(g, 25, 5)).toBe(2);
    expect(run(g, 25, 3)).toBe(1);
    expect(run(g, 25, 12)).toBe(0);
    expect(run(g, 60, 60)).toBe(0); // never back up: the look does not flip
  });

  it('stays at half steps when those are fast enough', () => {
    const g = new CloudGovernor(2);
    run(g, 30, 8);
    expect(g.level).toBe(1);
    expect(run(g, 60, 60)).toBe(1);
  });

  it('ignores slow starts, single slow seconds and gaps', () => {
    const g = new CloudGovernor(2);
    run(g, 15, 2.5); // page loading
    for (let i = 0; i < 10; i++) { run(g, 60, 5); run(g, 20, 1); g.frame(0.1); }
    expect(g.level).toBe(2);
  });
});

describe('cloud deck', () => {
  it('starts flat only on software renderers', () => {
    expect(startCloudLevel('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe(0);
    expect(startCloudLevel('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(0);
    expect(startCloudLevel('ANGLE (Intel, Mesa Intel(R) UHD Graphics 620, OpenGL ES 3.2)')).toBe(2);
    expect(startCloudLevel('')).toBe(2);
  });

  it('has fewer steps on each lower level and none for the flat sheet', () => {
    expect(CLOUD_STEPS[2]).toBeGreaterThan(CLOUD_STEPS[1]);
    expect(CLOUD_STEPS[0]).toBe(0);
    expect(cloudFrag).toContain('#if CLOUD_STEPS > 0');
  });

  it('reads the baked pattern in the deck and in the ground shadows; only the bake evaluates the noise', () => {
    expect(W_CLOUD).toContain('texture2D(uCloudMap');
    expect(W_CLOUD).not.toContain('wFbm5');
    expect(W_CLOUD_PATTERN).toContain('wFbm5');
  });

  it('draws both faces of the slab', () => {
    const g = slabFaces(300, 0.05, 20, 48, CLOUD_THICK_KM), p = g.getAttribute('position');
    const heights = new Set(Array.from({ length: p.count }, (_, i) => +p.getY(i).toFixed(3)));
    expect([...heights].sort()).toEqual([0, CLOUD_THICK_KM]);
    expect(Math.max(...Array.from(g.index!.array))).toBe(p.count - 1);
    g.dispose();
  });
});
