import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Color } from 'three';
import { describe, expect, it } from 'vitest';
import { World } from '../sim/world';
import { BurnerFlames, findNozzles, flameGeometry, FLAME_LENGTH_R } from './burner';
import type { Palette } from './palette';
import { createSharedUniforms } from './shared';

const palette = new Proxy({}, { get: () => new Color().setScalar(0.5) }) as Palette;
/** A jet of boxes, drawn at 1/1000 and turned, with `n` nozzles of radius `r` whose aft rim is at z. */
function jet(n: 0 | 1 | 2, r = 0.5, z = 9, x = 0.9): Group {
  const g = new Group();
  g.add(new Mesh(new BoxGeometry(3, 1.5, 16), Object.assign(new MeshStandardMaterial(), { name: 'airframe' })));
  const metal = Object.assign(new MeshStandardMaterial(), { name: n === 1 ? 'nozzle titanium' : 'Heat-darkened exhaust metal.002' });
  for (const s of n === 2 ? [-1, 1] : n === 1 ? [0] : []) {
    const m = new Mesh(new CylinderGeometry(r, r * 1.15, 1.2, 24, 1, true).rotateX(Math.PI / 2), metal);
    m.position.set(s * x, -0.3, z - 0.6);
    g.add(m);
  }
  const holder = new Group();
  holder.add(g); holder.scale.setScalar(0.001); holder.rotation.set(0.3, 1.1, -0.4); holder.position.set(5, 9, -3);
  return g;
}

describe('findNozzles', () => {
  it('measures one engine on the centreline', () => {
    const [n, ...rest] = findNozzles(jet(1, 0.55));
    expect(rest).toHaveLength(0);
    expect(n.x).toBeCloseTo(0, 5); expect(n.y).toBeCloseTo(-0.3, 5); expect(n.z).toBeCloseTo(9, 4); expect(n.r).toBeGreaterThan(0.5); expect(n.r).toBeLessThan(0.65);
  });

  it('tells two engines apart, close together or far apart', () => {
    for (const x of [0.62, 1.4]) {
      const found = findNozzles(jet(2, 0.5, 8.4, x)).sort((a, b) => a.x - b.x);
      expect(found.map(n => +n.x.toFixed(2))).toEqual([-x, x]);
      expect(found.every(n => Math.abs(n.z - 8.4) < 1e-3)).toBe(true);
    }
  });

  it('is not misled by a tailhook in the same metal', () => {
    const j = jet(2, 0.45, 9, 1.2);
    const hook = new Mesh(new BoxGeometry(0.2, 0.2, 2), Object.assign(new MeshStandardMaterial(), { name: 'exhaust metal' }));
    hook.position.set(0, -0.4, 9.2);
    j.add(hook);
    expect(findNozzles(j).map(n => +Math.abs(n.x).toFixed(2))).toEqual([1.2, 1.2]);
  });

  it('finds nothing on a model without nozzle parts (still loading)', () => {
    expect(findNozzles(jet(0))).toEqual([]);
  });
});

describe('BurnerFlames', () => {
  it('shows a flame only while the burner is lit, and fades it in and out', () => {
    const j = jet(2), f = new BurnerFlames(createSharedUniforms(), palette);
    j.add(f);
    f.update(false, 1 / 60); expect(f.visible).toBe(false);
    f.update(true, 1 / 60); expect(f.lit).toBeGreaterThan(0); expect(f.lit).toBeLessThan(0.2);
    for (let i = 0; i < 30; i++) f.update(true, 1 / 60);
    expect(f.lit).toBe(1); expect(f.nozzles).toHaveLength(2);
    for (let i = 0; i < 30; i++) f.update(false, 1 / 60);
    expect(f.visible).toBe(false);
    f.update(true, 0); expect(f.lit).toBe(1); // paused picture: the final state at once
    f.dispose();
  });

  it('draws nothing before the exterior has loaded', () => {
    const j = jet(0), f = new BurnerFlames(createSharedUniforms(), palette);
    j.add(f);
    for (let i = 0; i < 60; i++) f.update(true, 1 / 60);
    expect(f.visible).toBe(false);
    f.dispose();
  });

  it('starts at the rim and ends a few nozzle radii behind it', () => {
    const g = flameGeometry([{ x: 0, y: 0, z: 9, r: 0.5 }]);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.z).toBeCloseTo(9, 1);
    expect(g.boundingBox!.max.z).toBeCloseTo(9 + 0.5 * FLAME_LENGTH_R, 5);
    g.dispose();
  });
});

describe('Aircraft.burner', () => {
  const fly = (speed: number, afterburner: boolean) => {
    const w = new World(1);
    const ac = w.spawnAircraft({ side: 'blue', type: 'f15c', controller: 'script', pos: { x: 0, y: 9000, z: 0 }, heading: 0, speed: 250 });
    ac.cmd.speed = speed; ac.cmd.afterburner = afterburner;
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    return { ac, w };
  };
  it('is lit when the autopilot needs more than military power, not when it is only allowed', () => {
    expect(fly(450, true).ac.burner).toBe(true);
    expect(fly(450, false).ac.burner).toBe(false);
    expect(fly(200, true).ac.burner).toBe(false);
  });
  it('follows the throttle in BFM and is recorded for the replay', () => {
    const { ac, w } = fly(250, false);
    ac.cmd.bfm = { bank: 0, g: 1, throttle: 'ab' }; w.step(1); expect(ac.burner).toBe(true);
    expect(w.recording.at(-1)!.aircraft[0].burner).toBe(true);
    ac.cmd.bfm = { bank: 0, g: 1, throttle: 'mil' }; w.step(1); expect(ac.burner).toBe(false);
  });
});
