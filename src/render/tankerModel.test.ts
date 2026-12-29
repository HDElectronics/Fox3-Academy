import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Box3, Color, Group, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FLIGHT_OPS } from '../data/flightOps';
import { TANKERS } from '../data/tankers';
import { basketRest, boomPoint, greenHoldPoint, precontactPoint } from '../sim/flightOps/aar';
import type { AarState, FlightOpsJetData, TankerFrameVec, TankerId } from '../sim/flightOps/types';
import type { AssetId } from './assetRegistry';
import type { Palette } from './palette';
import { createSharedUniforms } from './shared';
import type { HoseTube } from './flightOps/hose';
import { rollPoint, TANKER_LAYOUT, TankerMesh } from './flightOps/tanker';
import { bindTankerModel, PROP_RAD_MAX, TANKER_FILE } from './flightOps/tankerModel';

const assets = vi.hoisted(() => [] as { id: string; disposed: boolean; resolve(content: unknown): void }[]);
vi.mock('./assets', async () => {
  const { Group } = await import('three');
  return { AssetVisual: class extends Group {
    content: Group | null = null;
    setFar(on: boolean) {
      const far = this.content?.getObjectByName('far');
      if (far) far.visible = on;
    }
    private entry: typeof assets[number];
    constructor(id: string, opts: { onReady?(v: Group): void }) {
      super();
      this.entry = { id, disposed: false, resolve: content => {
        if (this.entry.disposed) return;
        this.content = content as Group;
        this.add(this.content); opts.onReady?.(this);
      } };
      assets.push(this.entry);
    }
    override dispose(): void { this.entry.disposed = true; }
  } };
});

const IDS = Object.keys(TANKERS) as TankerId[];
const palette = new Proxy({}, { get: () => new Color(0.5, 0.5, 0.5) }) as Palette;
const files = new Map<string, Group>();
const load = async (id: AssetId) => {
  const data = await readFile(new URL(`../assets/models/${id}.glb`, import.meta.url));
  return (await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
};
beforeAll(async () => { for (const id of new Set(Object.values(TANKER_FILE))) files.set(id, await load(id)); });
afterAll(() => { for (const f of files.values()) f.traverse(o => { if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose(); }); });
beforeEach(() => { assets.length = 0; });

const file = (id: TankerId) => files.get(TANKER_FILE[id])!.clone(true);
const driven = (root: Object3D, drive: string) => {
  const out: Object3D[] = [];
  root.traverse(o => { if (o.userData.fox3_drive === drive) out.push(o); });
  return out;
};
const mesh = (id: TankerId, onReady?: () => void) => new TankerMesh(createSharedUniforms(), palette, id, { onReady });
const arrive = (id: TankerId) => { const m = mesh(id); assets.at(-1)!.resolve(file(id)); return m; };
const state = (id: TankerId, over: Partial<AarState> = {}): AarState => ({
  tanker: id, kind: TANKERS[id].kind, tankerPos: { x: 0, y: 0, z: 0 }, tankerHeading: 0, tankerBank: 0,
  connected: false, tip: { aft: 0, right: 0, up: 0 }, ...over,
} as AarState);
const world = (o: Object3D, p = new Vector3()) => { o.updateWorldMatrix(true, false); return o.localToWorld(p.clone()); };
const near = (a: Vector3, b: TankerFrameVec, digits = 2) => {
  expect(a.x).toBeCloseTo(b.right, digits); expect(a.y).toBeCloseTo(b.up, digits); expect(a.z).toBeCloseTo(b.aft, digits);
};
/** Boom nozzle: the point of the inner tube at the length it was authored with. */
const nozzle = (m: TankerMesh) => {
  const boom = driven(m, 'boom')[0]!, inner = driven(m, 'boom.inner')[0]!;
  return world(inner, new Vector3(...boom.userData.fox3_axis as [number, number, number]).multiplyScalar(boom.userData.fox3_travel as number));
};

describe('tanker exterior files on the sim geometry', () => {
  it.each(IDS)('sets the %s down so its hose exit or boom hinge is the sim point, without moving it sideways', id => {
    const content = file(id), T = TANKERS[id], model = bindTankerModel(content, T)!;
    expect(model).not.toBeNull();
    expect(Math.abs(model.offset.x)).toBeLessThan(0.05);
    content.position.copy(model.offset);
    if (T.drogue) near(world(driven(content, 'hose').find(o => world(o).x * T.drogue!.pod.right > 0)!), T.drogue.pod);
    if (T.boom) near(world(driven(content, 'boom')[0]!), T.boom.pivot);
    // The stand-in sits in the same place, so the swap does not jump.
    const box = new Box3().setFromObject(content, true), L = TANKER_LAYOUT[id];
    expect(Math.abs(box.min.z - L.noseAft)).toBeLessThan(0.5);
    expect(Math.abs(model.offset.y - L.axisUp)).toBeLessThan(0.2);
    expect(Math.abs(box.max.x - L.wing.semi)).toBeLessThan(0.6);
  });

  it('shows the wing pods on the MPRS only', () => {
    for (const id of ['kc135', 'kc135mprs'] as const) {
      const content = file(id);
      bindTankerModel(content, TANKERS[id]);
      expect(driven(content, 'pods').map(o => o.visible)).toEqual([id === 'kc135mprs']);
    }
  });

  it('refuses a file without the nodes it needs', () => {
    expect(bindTankerModel(new Group(), TANKERS.il78m)).toBeNull();
    expect(bindTankerModel(file('il78m'), TANKERS.kc135)).toBeNull();
  });

  it('keeps the receiver out of the airframe from pre-contact to contact and at the boom limits', async () => {
    const v = new Vector3();
    for (const d of Object.values(FLIGHT_OPS) as FlightOpsJetData[]) for (const id of d.aar?.tankers ?? []) {
      const T = TANKERS[id], content = file(id), c = d.aar!.contactPointM.value;
      const model = bindTankerModel(content, T)!;
      content.position.copy(model.offset);
      content.updateMatrixWorld(true);
      const jet = new Box3().setFromObject(await load(d.id as AssetId), true);
      const tips = [precontactPoint(T, d), T.drogue ? basketRest(T) : boomPoint(T), ...(T.drogue ? [greenHoldPoint(T)] : [])];
      if (T.boom) for (const e of T.boom.limits.value.elevDeg) for (const x of T.boom.limits.value.extM) tips.push(boomPoint(T, e, x));
      for (const tip of tips) {
        const box = jet.clone().translate(v.set(tip.right - c.right, tip.up - c.up, tip.aft + c.fwd));
        let hits = 0;
        content.traverse(o => {
          if (!(o instanceof Mesh) || /^boom/.test(o.name)) return;
          const p = (o.geometry as BufferGeometry).getAttribute('position');
          for (let i = 0; i < p.count; i++) if (box.containsPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld))) hits++;
        });
        expect(hits, `${d.id} behind the ${id}, tip ${JSON.stringify(tip)}`).toBe(0);
      }
    }
  });
});

describe('TankerMesh with its exterior file', () => {
  it('keeps the live rig in place of the fixed distant copy for moving tankers', () => {
    for (const id of ['kc135', 'kc135mprs', 'kc130'] as const) {
      const m = arrive(id);
      expect(m.getObjectByName('far')?.visible, id).toBe(false);
      m.dispose();
    }
  });

  it('flies the stand-in while the file loads, swaps once, and keeps it when the file never comes or does not fit', () => {
    const ready = vi.fn(), m = mesh('kc135', ready);
    const standIn = m.getObjectByName('flightOps:tankerStandIn')!, codeBoom = m.getObjectByName('flightOps:boom')!;
    m.update(state('kc135', { boom: { elevDeg: 25, azDeg: 0, extM: 11 } as AarState['boom'] }));
    expect(assets.map(a => a.id)).toEqual(['kc135']);
    expect(standIn.visible && codeBoom.visible).toBe(true);
    expect(ready).not.toHaveBeenCalled();
    assets[0]!.resolve(file('kc135'));
    expect(ready).toHaveBeenCalledTimes(1);
    expect(standIn.visible || codeBoom.visible).toBe(false);
    // The boom keeps the pose it had before the file arrived.
    near(nozzle(m), boomPoint(TANKERS.kc135, 25, 11));
    m.dispose();
    expect(assets[0]!.disposed).toBe(true);

    const bad = mesh('kc130', ready);
    assets[1]!.resolve(new Group());
    expect(bad.getObjectByName('flightOps:tankerStandIn')!.visible).toBe(true);
    expect(ready).toHaveBeenCalledTimes(1);
    bad.dispose();
  });

  it('does nothing when the file arrives after disposal', () => {
    const ready = vi.fn(), m = mesh('il78m', ready);
    m.dispose();
    assets[0]!.resolve(file('il78m'));
    expect(ready).not.toHaveBeenCalled();
  });

  it('runs the hose from the end of the model pod to the basket, level and in the turn', () => {
    for (const id of ['il78m', 'kc135mprs', 'kc130'] as const) for (const bank of [0, -20 * Math.PI / 180]) {
      const m = arrive(id);
      m.update(state(id, { tankerBank: bank }));
      const tube = m.getObjectByName('flightOps:hoseTube') as HoseTube, p = tube.geometry.getAttribute('position');
      const ring = (from: number) => { const c = new Vector3(); for (let k = 0; k < tube.sides; k++) c.add(new Vector3().fromBufferAttribute(p, from + k)); return c.divideScalar(tube.sides); };
      const exit = world(driven(m, 'hose').find(o => o.position.x < 0)!);
      expect(ring(0).distanceTo(exit), id).toBeLessThan(0.05);
      near(exit, rollPoint(TANKERS[id].drogue!.pod, bank));
      near(ring(p.count - tube.sides), basketRest(TANKERS[id]));
      m.dispose();
    }
  });

  it('puts the boom nozzle on the sim point over the whole envelope, level and in the turn', () => {
    const m = arrive('kc135'), T = TANKERS.kc135;
    for (const bank of [0, -20 * Math.PI / 180]) for (const elevDeg of [20, 30, 40]) for (const azDeg of [-15, 0, 15]) for (const extM of [9, 12, 15]) {
      m.update(state('kc135', { tankerBank: bank, boom: { elevDeg, azDeg, extM } as AarState['boom'] }));
      near(nozzle(m), boomPoint(T, elevDeg, extM, azDeg));
      near(world(driven(m, 'boom')[0]!), rollPoint(T.boom!.pivot, bank));
    }
    const tip = { aft: 27.9, right: 0.4, up: -7.6 };
    m.update(state('kc135', { connected: true, tip, boom: { elevDeg: 30, azDeg: 0, extM: 12 } as AarState['boom'] }));
    near(nozzle(m), tip);
    m.dispose();
  });

  it('turns the propellers with the distance flown, slowly enough to read, and stops with the sim', () => {
    const m = arrive('kc130'), prop = driven(m, 'propeller');
    expect(prop).toHaveLength(4);
    const angle = () => prop[0]!.quaternion.clone();
    m.update(state('kc130'));
    const still = angle();
    m.update(state('kc130'));
    expect(angle().angleTo(still)).toBeCloseTo(0, 6);
    m.update(state('kc130', { tankerPos: { x: 0, y: 0, z: -1.5 } }));
    expect(angle().angleTo(still)).toBeGreaterThan(0.1);
    const before = angle();
    m.update(state('kc130', { tankerPos: { x: 0, y: 0, z: -900 } }));
    expect(angle().angleTo(before)).toBeLessThanOrEqual(PROP_RAD_MAX + 1e-6);
    expect(prop[0]!.children.every(c => !c.castShadow)).toBe(true);
    m.dispose();
  });
});
