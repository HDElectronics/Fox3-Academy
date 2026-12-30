import { Group, Mesh, Object3D, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { shows } from './picture';
import { asSymbology, LAYER } from './shared';
import { MOST_PIXELS, pictureDpr } from './stage';
import { coverCasters } from './sunShadow';

describe('picture', () => {
  it('draws the smoke layer only when something in it shows', () => {
    const s = new Scene(); expect(shows(s)).toBe(false);
    const g = new Group(), m = new Mesh(); s.add(g, new Object3D()); expect(shows(s)).toBe(false);
    g.add(m); expect(shows(s)).toBe(true);
    m.visible = false; expect(shows(s)).toBe(false);
    m.visible = true; g.visible = false; expect(shows(s)).toBe(false);
  });

  it('puts a whole branch on the symbology layer', () => {
    const g = new Group(), m = new Mesh(); g.add(m); asSymbology(g);
    expect([g, m].every(o => o.layers.isEnabled(LAYER.symbology) && !o.layers.isEnabled(LAYER.world))).toBe(true);
  });

  it('keeps the pixel count within the level\'s limit', () => {
    expect(pictureDpr(1280, 720, 1, 'high')).toBe(1);
    expect(pictureDpr(1280, 720, 2, 'high')).toBe(2);
    expect(pictureDpr(1280, 720, 2, 'low')).toBe(1);
    const k = pictureDpr(2560, 1440, 2, 'high'); expect(2560 * k * 1440 * k).toBeCloseTo(MOST_PIXELS.high, -2);
    const l = pictureDpr(1920, 1080, 1, 'low'); expect(l).toBeLessThan(1); expect(1920 * l * 1080 * l).toBeCloseTo(MOST_PIXELS.low, -2);
  });
});

describe('sun shadow cover', () => {
  const at = (x: number, r: number) => ({ at: new Vector3(x, 0, 0), r }), out = () => ({ at: new Vector3(), r: 0 });
  it('holds neighbours that fit, leaves out the ones that do not', () => {
    const c = coverCasters(at(0, 1), [at(4, 1), at(100, 1)], 10, out());
    expect(c.at.x).toBeCloseTo(2); expect(c.r).toBeCloseTo(3);
  });
  it('does not grow for a caster already inside', () => {
    const c = coverCasters(at(0, 5), [at(1, 1)], 10, out()); expect([c.at.x, c.r]).toEqual([0, 5]);
  });
});
