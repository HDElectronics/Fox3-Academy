/** [OWNER: page-harm] Vehicle and HARM art: builds, sizes, budgets, animation and cleanup (node, no WebGL). */
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { Box3, Color, Group, Mesh, Quaternion, Vector3, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Palette } from '../../render/palette';
import {
  HARM_LENGTH_M, VEHICLE_ASSET, VEHICLE_IDS, VEHICLE_INFO, VEHICLE_SIZE, animateVehicle, buildHarm, buildVehicle, disposeVehicle,
  meshCount, modelRig, radarPose, setHarmLost, setVehicleWreck,
} from './models';
import type { VehicleId } from './types';

/** The library exterior, loaded by hand: `finish` puts the real file in, as the browser would once it has arrived. */
interface FakeAsset extends Group { assetId: string; disposed: boolean; override: Material | null; setFar(on: boolean): void; finish(): Promise<void> }
vi.mock('../../render/assets', async () => {
  const three = await import('three');
  return { AssetVisual: class extends three.Group {
    content: Group | null = null;
    bounds: Box3 | null = null;
    disposed = false;
    override: Material | null = null;
    constructor(readonly assetId: string, private readonly opts: { onReady?: (v: Group) => void }) { super(); }
    async finish(): Promise<void> {
      const content = await exterior(this.assetId);
      if (this.disposed) return;
      this.bounds = new three.Box3().setFromObject(content, true);
      this.content = content;
      this.add(content);
      this.opts.onReady?.(this);
    }
    setWreck(m: Material | null): void { this.setMaterial(m); }
    setMaterial(m: Material | null): void { this.override = m; }
    setFar = vi.fn();
    override dispose(): void { this.disposed = true; }
  } };
});

async function exterior(id: string): Promise<Group> {
  const data = await readFile(new URL(`../../assets/models/${id}.glb`, import.meta.url));
  return (await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}
const assetOf = (g: Object3D) => modelRig(g)?.asset as unknown as FakeAsset;
/** Yaw of a node as the eye sees it, whatever its parents do. */
function seenYaw(o: Object3D): number {
  o.updateWorldMatrix(true, false);
  const d = new Vector3(0, 0, -1).applyQuaternion(o.getWorldQuaternion(new Quaternion()));
  return Math.atan2(-d.x, -d.z);
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const palette = new Proxy({}, { get: () => new Color(0.5, 0.5, 0.5) }) as Palette;
const ALL: VehicleId[] = ['sa6-str', 'sa6-tel', 'sa8', 'sa11-sr', 'sa11-telar', 'sa11-cp', 'sa15', 'sa10-sr', 'sa10-tr', 'sa10-ln'];

function bounds(o: Object3D): Box3 {
  o.updateMatrixWorld(true);
  return new Box3().setFromObject(o);
}

describe('HARM page vehicle models', () => {
  it('lists every vehicle with a name, and RWR symbols on the emitters', () => {
    expect([...VEHICLE_IDS].sort()).toEqual([...ALL].sort());
    for (const id of ALL) {
      expect(VEHICLE_INFO[id].name.length).toBeGreaterThan(3);
      expect(VEHICLE_SIZE[id].every(v => v > 0)).toBe(true);
    }
    expect(VEHICLE_INFO['sa6-str'].rwr).toBe('6');
    expect(VEHICLE_INFO['sa10-sr'].rwr).toBe('BB');
    expect(VEHICLE_INFO['sa11-sr'].rwr).toBe('SD');
    expect(VEHICLE_INFO['sa6-tel'].rwr).toBeNull();
    expect(VEHICLE_INFO['sa11-cp'].rwr).toBeNull();
    expect(VEHICLE_INFO['sa10-ln'].rwr).toBeNull();
  });

  it.each(ALL)('%s builds on the ground at about its size, within the mesh budget', id => {
    const g = buildVehicle(id, palette);
    const rig = modelRig(g);
    expect(rig).not.toBeNull();
    expect(meshCount(g)).toBeGreaterThan(0);
    expect(meshCount(g)).toBeLessThanOrEqual(18);
    const b = bounds(rig?.fallback ?? g);
    const size = b.getSize(new Vector3());
    expect(Math.abs(b.min.y)).toBeLessThan(0.05);
    const [L, W, H] = VEHICLE_SIZE[id];
    expect(size.z / L).toBeGreaterThan(0.65); expect(size.z / L).toBeLessThan(1.35);
    expect(size.x / W).toBeGreaterThan(0.65); expect(size.x / W).toBeLessThan(1.35);
    expect(size.y / H).toBeGreaterThan(0.65); expect(size.y / H).toBeLessThan(1.35);
    const asset = assetOf(g);
    disposeVehicle(g);
    expect(modelRig(g)).toBeNull();
    expect(asset.disposed).toBe(true);
  });

  it.each(ALL)('%s draws its stand-in until the file is in, then the file at the size the scenes use', async id => {
    const onReady = vi.fn();
    const g = buildVehicle(id, palette, { onReady });
    const rig = modelRig(g)!, asset = assetOf(g);
    expect(asset.assetId).toBe(VEHICLE_ASSET[id]);
    expect(rig.fallback.visible).toBe(true);
    await asset.finish();
    expect(onReady).toHaveBeenCalledOnce();
    expect(rig.fallback.visible).toBe(false);
    const b = new Box3().setFromObject(asset, true), size = b.getSize(new Vector3());
    expect(b.min.y).toBeCloseTo(0, 2);
    const [L, W, H] = VEHICLE_SIZE[id];
    expect(size.z).toBeCloseTo(L, 1); expect(size.x).toBeCloseTo(W, 1); expect(size.y).toBeCloseTo(H, 1);
    // Every part the stand-in turns has its node in the file.
    for (const part of rig.spin) expect(part.file?.userData.fox3_drive, part.obj.name).toBe('turn');
    disposeVehicle(g);
  });

  it.each(ALL.filter(id => VEHICLE_INFO[id].rwr))('%s: beam and antenna share one angle, and a wreck stops both', async id => {
    const g = buildVehicle(id, palette);
    g.position.set(40, 0, -12); g.rotation.y = 0.7; g.scale.setScalar(0.01);
    const rig = modelRig(g)!;
    const check = (part: Object3D) => {
      const pose = radarPose(g)!;
      expect(wrap(seenYaw(part) - seenYaw(g) - pose.yaw)).toBeCloseTo(0, 5);
      return pose;
    };
    animateVehicle(g, 1.3);
    const before = check(rig.spin[0]!.obj);
    expect(before.yaw).not.toBe(0);
    await assetOf(g).finish();
    expect(assetOf(g).setFar).toHaveBeenCalledWith(false);
    const node = rig.spin[0]!.file!;
    // The file arrives mid-turn and takes over the angle.
    expect(check(node).yaw).toBeCloseTo(before.yaw, 6);
    animateVehicle(g, 2.1);
    const pose = check(node);
    expect(pose.yaw).not.toBeCloseTo(before.yaw, 2);
    // The beam starts at the antenna: inside the turning part's box, give or take half a metre.
    g.updateMatrixWorld(true);
    const box = new Box3();
    node.traverse(o => { if (o instanceof Mesh) box.expandByObject(o, true); });
    expect(box.expandByScalar(0.5 * 0.01).containsPoint(g.localToWorld(new Vector3(pose.x, pose.y, pose.z)))).toBe(true);
    setVehicleWreck(g, true);
    expect(assetOf(g).override).toBe(rig.alt);
    animateVehicle(g, 3.4);
    expect(check(node)).toEqual(pose);
    disposeVehicle(g);
  });

  it('has no radar pose for launchers and the command post', () => {
    for (const id of ALL.filter(v => !VEHICLE_INFO[v].rwr)) {
      const g = buildVehicle(id, palette);
      expect(radarPose(g), id).toBeNull();
      disposeVehicle(g);
    }
  });

  it('keeps a file that arrives after disposal out of the scene', async () => {
    const onReady = vi.fn();
    const g = buildVehicle('sa8', palette, { onReady });
    const asset = assetOf(g);
    disposeVehicle(g);
    await asset.finish();
    expect(onReady).not.toHaveBeenCalled();
  });

  it('animates radar antennas and leaves wrecks still', () => {
    for (const id of ['sa6-str', 'sa8', 'sa11-sr', 'sa10-sr', 'sa10-tr', 'sa15'] as const) {
      const g = buildVehicle(id, palette);
      const spin = modelRig(g)?.spin ?? [];
      expect(spin.length).toBeGreaterThan(0);
      expect(() => animateVehicle(g, 1.3)).not.toThrow();
      const a = spin[0].obj.rotation.y;
      expect(a).not.toBe(0);
      setVehicleWreck(g, true);
      animateVehicle(g, 2.7);
      expect(spin[0].obj.rotation.y).toBe(a);
      g.traverse(o => { if (o instanceof Mesh && o.parent && o.parent !== modelRig(g)?.asset) expect(Array.isArray(o.material)).toBe(false); });
      setVehicleWreck(g, false);
      expect(modelRig(g)?.body.scale.y).toBe(1);
      disposeVehicle(g);
    }
    for (const id of ['sa6-tel', 'sa11-cp', 'sa10-ln'] as const) {
      const g = buildVehicle(id, palette);
      expect(modelRig(g)?.spin.length).toBe(0);
      expect(() => animateVehicle(g, 3)).not.toThrow();
      disposeVehicle(g);
    }
  });

  it('builds a 4.17 m HARM, nose toward −z, in one mesh', () => {
    const h = buildHarm(palette);
    const b = bounds(h);
    const size = b.getSize(new Vector3());
    expect(size.z).toBeCloseTo(HARM_LENGTH_M, 1);
    expect(b.min.z).toBeCloseTo(-HARM_LENGTH_M / 2, 1);
    expect(size.x).toBeLessThan(1.2);
    expect(meshCount(h)).toBe(1);
    setHarmLost(h, true);
    expect(modelRig(h)?.state).toBe(true);
    expect(() => animateVehicle(h, 1)).not.toThrow();
    disposeVehicle(h);
  });
});
