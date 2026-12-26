import { bindA10Rig, A10_HINGES } from './a10Rig';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, PropertyBinding, Raycaster, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindJetRig } from './jetRig';
import { getJetModel, JET_DIMENSIONS } from './jets';
import type { AircraftId } from '../data/types';

/** Protect the named moving parts through asset regeneration and static-mesh optimization. */
describe('bundled F-14 exterior rig', () => {
  it('retains separate wing pivots and symmetric aft sweep in the shipped GLB', async () => {
    const data = await readFile(new URL('../assets/models/f14b.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    try {
      const port = scene.getObjectByName(PropertyBinding.sanitizeNodeName('wing.swing.port'));
      const starboard = scene.getObjectByName(PropertyBinding.sanitizeNodeName('wing.swing.starboard'));
      expect(port).toBeDefined(); expect(starboard).toBeDefined();
      if (!port || !starboard) return;
      expect(port.position.x).toBeLessThan(0); expect(starboard.position.x).toBeGreaterThan(0);
      expect(port.position.x).toBeCloseTo(-starboard.position.x);
      expect(port.position.z).toBeCloseTo(starboard.position.z);
      const spread = new Box3().setFromObject(scene, true).getSize(new Vector3());
      const frontSpread = new Box3().setFromObject(port, true).min.z;
      port.rotation.y = 48 * Math.PI / 180; starboard.rotation.y = -48 * Math.PI / 180;
      const swept = new Box3().setFromObject(scene, true).getSize(new Vector3());
      const portBox = new Box3().setFromObject(port, true), rightBox = new Box3().setFromObject(starboard, true);
      expect(spread.x).toBeGreaterThan(19);
      expect(swept.x).toBeLessThan(spread.x * 0.8);
      expect(portBox.min.z).toBeGreaterThan(frontSpread);
      expect(portBox.min.x).toBeCloseTo(-rightBox.max.x, 2);
      expect(portBox.max.z).toBeCloseTo(rightBox.max.z, 2);
    } finally {
      scene.traverse(o => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    }
  });
});


describe('bundled A-10 exterior rig', () => {
  it('keeps the requested envelope and moves gear, flaps and both deceleron halves symmetrically', async () => {
    const data = await readFile(new URL('../assets/models/a10c.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    try {
      const clean = new Box3().setFromObject(scene, true);
      const size = clean.getSize(new Vector3());
      expect(size.x).toBeCloseTo(17.53, 2); expect(size.z).toBeCloseTo(16.26, 1);
      expect(clean.getCenter(new Vector3()).z).toBeCloseTo(0, 2);
      const canopy = scene.getObjectByName(PropertyBinding.sanitizeNodeName('static.Canopy glass'))!;
      expect(new Box3().setFromObject(canopy, true).max.z).toBeLessThan(-3);
      const rig = bindA10Rig(scene);
      expect(rig).not.toBeNull();
      const part = (name: string) => scene.getObjectByName(PropertyBinding.sanitizeNodeName(name))!;
      const bounds = (name: string) => new Box3().setFromObject(part(name), true);
      const originals = A10_HINGES.map(h => part(h.name).quaternion.clone());
      const flapUp = bounds('flap.port').min.y, top = bounds('deceleron.port.upper').max.y, bottom = bounds('deceleron.port.lower').min.y;
      rig!({ gear: 1, flaps: 1, speedbrake: 1, hook: 0 });
      scene.updateMatrixWorld(true);
      for (const side of ['port', 'starboard', 'nose']) expect(bounds('gear.' + side).min.y).toBeCloseTo(-1.95, 2);
      expect(bounds('flap.port').min.y).toBeLessThan(flapUp - .3);
      expect(bounds('flap.port').min.y).toBeCloseTo(bounds('flap.starboard').min.y);
      expect(bounds('deceleron.port.upper').max.y).toBeGreaterThan(top + .5);
      expect(bounds('deceleron.port.lower').min.y).toBeLessThan(bottom - .5);
      expect(bounds('deceleron.port.upper').max.y).toBeCloseTo(bounds('deceleron.starboard.upper').max.y);
      rig!({ gear: 0, flaps: 0, speedbrake: 0, hook: 0 });
      A10_HINGES.forEach((h, i) => expect(part(h.name).quaternion.angleTo(originals[i]!)).toBeCloseTo(0));
      const restored = new Box3().setFromObject(scene, true);
      expect(restored.min.distanceTo(clean.min)).toBeLessThan(1e-5);
      const broken = scene.clone(true); broken.getObjectByName(PropertyBinding.sanitizeNodeName('flap.port'))!.removeFromParent();
      expect(bindA10Rig(broken)).toBeNull();
    } finally {
      scene.traverse(o => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    }
  });

  it('retains 11 labelled pylons, and the rocket pod is open at its seven labelled tubes', async () => {
    async function labels(file: string) {
      const data = await readFile(new URL(`../assets/models/${file}.glb`, import.meta.url));
      const doc = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString());
      return doc.scenes[0].extras.partNames as string[];
    }
    expect((await labels('a10c')).filter(n => n.startsWith('Pylon '))).toHaveLength(11);
    const tubes = (await labels('apkws')).filter(n => n.startsWith('Tube opening '));
    expect(new Set(tubes).size).toBe(7);
    // Not painted dots: just inside each rim the eye passes the front plate, between two tubes it does not.
    const data = await readFile(new URL('../assets/models/apkws.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    scene.updateMatrixWorld(true);
    const front = new Box3().setFromObject(scene, true).min.z;
    const depth = (x: number, y: number) => new Raycaster(new Vector3(x, y, front - 1), new Vector3(0, 0, 1)).intersectObject(scene, true)[0]!.distance - 1;
    const plate = depth(0.040, 0);
    for (let k = 0; k < 7; k++) {
      const a = k * Math.PI / 3, x = k < 6 ? 0.080 * Math.sin(a) : 0, y = k < 6 ? 0.080 * Math.cos(a) : 0;
      expect(depth(x + 0.0325, y), 'tube ' + k).toBeGreaterThan(plate + 0.1);
    }
  });
});

/** Jets whose files carry their own gear, flaps, brake and hook (scripts/assets/source/aircraft/jetkit.py). */
const RIGGED: AircraftId[] = ['fa18c', 'f15c', 'f16c', 'f14b', 'm2000c', 'jf17', 'su27', 'j11a', 'su33'];
describe.each(RIGGED)('bundled %s exterior rig', id => {
  it('has the app\'s length and span, stands on its wheels, and moves every part the right way', async () => {
    const data = await readFile(new URL(`../assets/models/${id}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    const rig = bindJetRig(scene)!;
    const spec = getJetModel(id).parts!;
    expect([...rig.drives].sort()).toEqual([...new Set(spec.list.map(p => ({ gearLeg: 'gear', gearDoor: 'gear', flaps: 'flaps', brake: 'speedbrake', hook: 'hook' })[p.drive]))].sort());
    const nodes: { name: string; drive: string; node: Object3D }[] = [];
    scene.traverse(node => { if (node.userData.fox3_drive) nodes.push({ name: node.name, drive: node.userData.fox3_drive, node }); });
    const visible = () => {
      scene.updateMatrixWorld(true);
      const box = new Box3();
      scene.traverseVisible(o => { if (o instanceof Mesh) box.expandByObject(o, true); });
      return box;
    };
    rig.apply({ gear: 0, flaps: 0, speedbrake: 0, hook: 0 });
    const clean = visible(), size = clean.getSize(new Vector3());
    expect(size.z).toBeCloseTo(JET_DIMENSIONS[id].length, 1);
    expect(Math.abs(size.x - JET_DIMENSIONS[id].span)).toBeLessThan(0.1);
    const bounds = (n: Object3D) => { scene.updateMatrixWorld(true); return new Box3().setFromObject(n, true); };
    const closed = new Map(nodes.map(n => [n, bounds(n.node)]));
    rig.apply({ gear: 1, flaps: 1, speedbrake: 1, hook: 1 });
    for (const n of nodes) {
      const open = bounds(n.node), was = closed.get(n)!;
      if (n.drive === 'gear') expect(open.min.y, n.name).toBeCloseTo(-spec.groundClearanceM, 1);
      if (n.drive === 'flaps' || n.drive === 'hook') expect(open.min.y, n.name).toBeLessThan(was.min.y - 0.15);
      if (n.drive === 'speedbrake') expect(open.getSize(new Vector3()).length() + open.getCenter(new Vector3()).distanceTo(was.getCenter(new Vector3())), n.name).toBeGreaterThan(was.getSize(new Vector3()).length() * 1.02);
    }
    // Port and starboard mirror each other.
    for (const n of nodes.filter(x => /port/.test(x.name))) {
      const twin = nodes.find(x => x.name === n.name.replace('port', 'starboard'))!;
      expect(bounds(n.node).min.y, n.name).toBeCloseTo(bounds(twin.node).min.y, 3);
      expect(bounds(n.node).min.x, n.name).toBeCloseTo(-bounds(twin.node).max.x, 3);
    }
  });
});
