import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box3, BoxGeometry, Color, Group, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PropertyBinding, Vector3 } from 'three';
import { JetMesh, jetMaterials } from './jets';
import { BurnerFlames } from './burner';
import type { Effects } from './effects';
import type { Palette } from './palette';

vi.mock('./assets', async () => {
  const { Box3, Group, Vector3 } = await import('three');
  return { TINT_FAR: 0.65, TINT_NEAR: 0.08, tintForSize: (px: number) => px, AssetVisual: class extends Group {
    ready = false;
    content: Group | null = null;
    bounds = new Box3(new Vector3(-9, -1, -10), new Vector3(9, 4, 10));
    tint: Color | null = null;
    material: Material | null = null;
    disposed = false;
    constructor(_id: string, private opts: { onReady?: () => void }) { super(); }
    async finish(content = new Group()) {
      await Promise.resolve();
      if (this.disposed) return;
      this.content = content; this.add(content); this.ready = true; this.opts.onReady?.();
    }
    setTint(tint: Color | null) { this.tint = tint; }
    glow = 0;
    setExhaustGlow(power: number) { this.glow = power; }
    setFar() {} setTintMix() { /* covered in assets.test.ts */ }
    setMaterial(material: Material | null) { this.material = material; }
    setWreck() {}
    override dispose() { this.disposed = true; this.clear(); }
  } };
});

type TestAsset = Group & {
  ready: boolean; content: Group | null; tint: Color | null; material: Material | null;
  glow: number; disposed: boolean; finish(content?: Group): Promise<void>;
};
const palette = new Proxy({}, { get: (_, key) => new Color(key === 'friendly' ? 'blue' : key === 'hostile' ? 'red' : 'grey') }) as Palette;
const jets: JetMesh[] = [];
function jet(id: ConstructorParameters<typeof JetMesh>[0] = 'fa18c', opts = {}) {
  const j = new JetMesh(id, 'blue', palette, opts); jets.push(j); return j;
}
function exterior(j: JetMesh) { return j.getObjectByName('exterior:' + j.aircraft) as TestAsset; }
afterEach(() => { for (const j of jets.splice(0)) j.dispose(); });

describe('aircraft asset adoption', () => {
  it('lights the nozzle with the attached flame and clears it on rewind or removal', async () => {
    const j = jet('f16c'), a = exterior(j), content = new Group();
    content.userData.nozzles = [{ x: 0, y: 0, z: 10, r: .5 }];
    const flame = new BurnerFlames({ plume() {} } as unknown as Effects);
    j.add(flame);
    await a.finish(content);
    flame.update(true, .05); j.updateMatrixWorld();
    expect(a.glow).toBeGreaterThan(0);
    expect(a.glow).toBe(flame.lit);
    flame.update(false, 0); j.updateMatrixWorld();
    expect(a.glow).toBe(0);
    flame.update(true, 0); j.updateMatrixWorld();
    expect(a.glow).toBe(1);
    flame.dispose();
    expect(a.glow).toBe(0);
  });

  it('keeps the procedural jet while pending and replaces it only after load; normalizes length', async () => {
    const onReady = vi.fn();
    const j = jet('fa18c', { onReady }); const a = exterior(j);
    expect(j.body.visible).toBe(true); expect(j.usingAsset).toBe(false);
    await a.finish();
    expect(j.body.visible).toBe(false); expect(j.usingAsset).toBe(true);
    expect(a.scale.x).toBeCloseTo(j.lengthM / 20);
    expect(onReady).toHaveBeenCalledOnce();
  });

  it('keeps every procedural part usable when loading does not complete', () => {
    const j = jet();
    j.setConfig({ gear: 1, flaps: 1, speedbrake: 1, hook: 1 });
    expect(j.body.visible).toBe(true); expect(j.usingAsset).toBe(false);
    expect(j.children.filter(c => c.name.startsWith('part:')).every(c => c.visible)).toBe(true);
  });

  it.each(['gear', 'flaps', 'speedbrake', 'hook'] as const)('keeps the exterior on screen and adds the simple part for deployed %s when the file has none', async drive => {
    const j = jet(); const a = exterior(j);
    j.setConfig({ [drive]: 1 });
    await a.finish();
    expect(j.usingAsset).toBe(true); expect(j.body.visible).toBe(false);
    expect(j.children.some(c => c.name.startsWith('part:') && c.visible)).toBe(true);
    j.setConfig({ [drive]: 0 });
    expect(j.usingAsset).toBe(true); expect(j.body.visible).toBe(false);
    expect(j.children.filter(c => c.name.startsWith('part:')).some(c => c.visible)).toBe(false);
  });

  it('moves the hinges a file carries instead of adding simple parts, and only for those drives', async () => {
    const j = jet(); const content = new Group();
    const gear = new Group(), flap = new Group();
    gear.userData = { fox3_drive: 'gear', fox3_axis: [1, 0, 0], fox3_travel: 1.5 };
    flap.userData = { fox3_drive: 'flaps', fox3_axis: [1, 0, 0], fox3_travel: 0.6 };
    content.add(gear, flap);
    j.setConfig({ gear: 1, speedbrake: 1 }); // before loading
    await exterior(j).finish(content);
    expect(gear.visible).toBe(true); expect(gear.rotation.x).toBeCloseTo(0);
    expect(flap.visible).toBe(true); expect(flap.rotation.x).toBeCloseTo(0);
    const shown = () => new Set(j.children.filter(c => c.name.startsWith('part:') && c.visible).map(c => c.name));
    expect(shown()).toEqual(new Set(['part:brake']));
    j.setConfig({ gear: 0, flaps: 1, speedbrake: 0 });
    expect(gear.visible).toBe(false); expect(gear.rotation.x).toBeCloseTo(1.5); expect(flap.rotation.x).toBeCloseTo(0.6);
    expect(shown()).toEqual(new Set());
  });

  it('keeps asset material slots separate from procedural side and borrowed ghost materials', async () => {
    const j = jet(); const a = exterior(j); const content = new Group();
    const original = [new MeshBasicMaterial(), new MeshBasicMaterial()];
    const mesh = new Mesh(new BoxGeometry(), original); content.add(mesh);
    await a.finish(content);
    j.setSide('red', palette);
    expect(j.body.material).toBe(jetMaterials(palette, 'red'));
    expect(mesh.material).toBe(original);
    expect(a.tint).toEqual(palette.hostile);
    const ghost = new MeshBasicMaterial(); const dispose = vi.spyOn(ghost, 'dispose');
    j.setMaterial(ghost);
    expect(j.body.material).toBe(ghost); expect(a.material).toBe(ghost);
    j.setSide('neutral', palette);
    expect(a.material).toBe(null); expect(a.tint).toBe(null);
    j.dispose(); expect(dispose).not.toHaveBeenCalled();
    mesh.geometry.dispose(); original.forEach(m => m.dispose()); ghost.dispose();
  });

  it('does not attach late results or request rendering after disposal', async () => {
    const onReady = vi.fn(); const j = jet('f15c', { onReady }); const a = exterior(j);
    const dispose = vi.spyOn(a, 'dispose'); const parent = new Group(); parent.add(j);
    const pending = a.finish();
    j.dispose(); j.dispose(); await pending;
    expect(dispose).toHaveBeenCalledOnce(); expect(onReady).not.toHaveBeenCalled();
    expect(a.content).toBe(null); expect(j.parent).toBe(null); expect(j.usingAsset).toBe(false);
  });

  it('applies pre-load F-14 sweep to both asset pivots and narrows span without moving the fixed body', async () => {
    const j = jet('f14b'); const a = exterior(j); const content = new Group();
    const pivots: Object3D[] = [];
    for (const sign of [-1, 1]) {
      const pivot = new Group();
      pivot.name = PropertyBinding.sanitizeNodeName('wing.swing.' + (sign < 0 ? 'port' : 'starboard'));
      pivot.position.set(sign * 2.8, 0.18, 1.55);
      const tip = new Object3D(); tip.position.set(sign * 7, 0, 1); pivot.add(tip);
      pivots.push(pivot); content.add(pivot);
    }
    j.setSweep(68); await a.finish(content);
    expect(j.usingAsset).toBe(true);
    expect(pivots[0].rotation.y).toBeCloseTo(48 * Math.PI / 180);
    expect(pivots[1].rotation.y).toBeCloseTo(-48 * Math.PI / 180);
    const tipX = () => Math.abs(pivots[0].children[0].getWorldPosition(new Vector3()).x);
    const swept = tipX(); j.setSweep(20); const spread = tipX();
    expect(swept).toBeLessThan(spread);
    expect(content.position).toEqual(new Vector3());
    j.setSweep(NaN); expect(j.sweepDeg).toBe(20);
  });

  it('keeps the F-14 procedural fallback if a loaded model is missing wing pivots', async () => {
    const j = jet('f14b'); await exterior(j).finish();
    expect(j.usingAsset).toBe(false); expect(j.body.visible).toBe(true);
  });
});

describe('dark camouflage at a distance', () => {
  // The mocked tintForSize returns its argument, so 0.65 is a small far jet and 0.08 a large near one.
  const painted = async (id: 'su25t' | 'a10c') => {
    const j = jet(id), content = new Group(), paint = new MeshStandardMaterial(), glass = new MeshStandardMaterial();
    paint.name = id + ' airframe paint'; glass.name = 'canopy glass';
    content.add(new Mesh(new BoxGeometry(), paint), new Mesh(new BoxGeometry(), glass));
    await exterior(j).finish(content);
    return { j, paint, glass };
  };

  it('lifts the Su-25T with its side colour while it is small, and never close up or without a side', async () => {
    const { j, paint, glass } = await painted('su25t');
    j.setScreenSize(0.65);
    expect(paint.emissive.b).toBeGreaterThan(0.3); expect(paint.emissive.r).toBe(0); expect(glass.emissive.b).toBe(0);
    j.setSide('red', palette); j.setScreenSize(0.65);
    expect(paint.emissive.r).toBeGreaterThan(0.3); expect(paint.emissive.b).toBe(0);
    j.setScreenSize(0.08);
    expect(paint.emissive.getHex()).toBe(0);
    j.setScreenSize(0.65); j.setSide('neutral', palette); j.setScreenSize(0.65);
    expect(paint.emissive.getHex()).toBe(0);
  });

  it('leaves the light grey jets alone', async () => {
    const { j, paint } = await painted('a10c');
    j.setScreenSize(0.65);
    expect(paint.emissive.getHex()).toBe(0);
  });
});

describe('Rigged exterior adoption', () => {
  /** The hinges an exterior file carries, as jetkit.py writes them. */
  const HINGES = [
    { name: 'gear.nose', fox3_drive: 'gear', fox3_travel: 1.6 }, { name: 'gear.port', fox3_drive: 'gear', fox3_travel: 1.3, fox3_stays: 1 },
    { name: 'flap.port', fox3_drive: 'flaps', fox3_travel: 0.5 }, { name: 'deceleron.port.upper', fox3_drive: 'speedbrake', fox3_travel: 0.9 },
  ] as const;

  it('applies a pre-load configuration and keeps the exterior visible through repeated deployment', async () => {
    const j = jet('a10c'), a = exterior(j), content = new Group();
    for (const { name, ...hinge } of HINGES) {
      const pivot = new Group(); pivot.name = PropertyBinding.sanitizeNodeName(name);
      Object.assign(pivot.userData, hinge, { fox3_axis: [1, 0, 0] }); content.add(pivot);
    }
    const turn = (name: string) => content.getObjectByName(PropertyBinding.sanitizeNodeName(name))!.rotation.x;
    j.setConfig({ gear: 1, flaps: .5, speedbrake: 1 });
    await a.finish(content);
    expect(j.usingAsset).toBe(true); expect(j.body.visible).toBe(false);
    // Gear is authored down, everything else closed.
    for (const h of HINGES) expect(turn(h.name)).toBeCloseTo(h.fox3_travel * (h.fox3_drive === 'gear' ? 0 : j.config[h.fox3_drive]));
    expect(j.children.filter(n => n.name.startsWith('part:')).every(n => !n.visible)).toBe(true);
    j.setConfig({ gear: 0, flaps: 0, speedbrake: 0 });
    expect(j.usingAsset).toBe(true);
    for (const h of HINGES) expect(turn(h.name)).toBeCloseTo(h.fox3_drive === 'gear' ? h.fox3_travel : 0);
    // A stowed leg disappears, unless its wheel stays half out of the pod.
    expect(content.children.map(n => n.visible)).toEqual([false, true, true, true]);
  });

  it('adds the simple parts to the exterior when a file carries no hinges', async () => {
    const j = jet('a10c'); await exterior(j).finish();
    expect(j.usingAsset).toBe(true);
    j.setConfig({ speedbrake: 1 });
    expect(j.usingAsset).toBe(true); expect(j.body.visible).toBe(false);
    expect(j.children.some(c => c.name === 'part:brake' && c.visible)).toBe(true);
  });
});
