import { describe, expect, it } from 'vitest';
import { Mesh, MeshStandardMaterial } from 'three';
import type { Theme } from '../../ui/theme';
import { AtflirRange } from './range';
import { rangeTrees } from './rangeWorld';

const theme = {
  earth: '#81745b', placard: '#e6e0d2', panelMuted: '#898e86', panel: '#292e2a',
  screen: '#07110b', symDim: '#4b7e55', symHi: '#d1ffd5',
} as Theme;

describe('range view world', () => {
  it('plants no tree inside the fence or on a road, and always the same ones', () => {
    const t = rangeTrees();
    expect(t.length).toBe(260);
    for (const [x, z] of t) {
      expect(Math.abs(x) < 215 && Math.abs(z) < 150).toBe(false);
      expect(Math.abs(z - 155)).toBeGreaterThan(20);
    }
    expect(rangeTrees()).toEqual(t);
  });

  it('hides only the bare ground, never the depot, and gives it back to the sensor picture', () => {
    const range = new AtflirRange(theme, () => {});
    const hidden = () => range.children.filter(o => !o.visible && o instanceof Mesh).map(o => ((o as Mesh).material as MeshStandardMaterial).name).sort();
    const before = hidden();
    range.setBareGround(false);
    expect(hidden().filter(n => !before.includes(n))).toEqual(['desert sand', 'desert scrub', 'dry earth']);
    range.setBareGround(true);
    expect(hidden()).toEqual(before);
    range.dispose();
  });
});
