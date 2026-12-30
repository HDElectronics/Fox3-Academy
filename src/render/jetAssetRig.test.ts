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
      // The single-draw distance copy is spread and JetMesh switches it off during sweep.
      // Measure the articulated model, including its fixed glove and tailplanes.
      const nearSize = () => {
        scene.updateMatrixWorld(true);
        const bounds = new Box3();
        scene.traverse(o => { if (o instanceof Mesh && o.name !== 'far') bounds.expandByObject(o, true); });
        return bounds.getSize(new Vector3());
      };
      const spread = nearSize();
      const frontSpread = new Box3().setFromObject(port, true).min.z;
      const near = scene.children.filter(o => o.name !== 'far');
      for (const degrees of [0, 24, 48]) {
        port.rotation.y = degrees * Math.PI / 180; starboard.rotation.y = -port.rotation.y;
        scene.updateMatrixWorld(true);
        // From above, a strip through the glove must stay covered all the way onto the moving panel.
        for (const side of [-1, 1]) for (let x = 2.45; x < 3.8; x += .05) {
          const ray = new Raycaster(new Vector3(side * x, 4, port.position.z + .65), new Vector3(0, -1, 0));
          expect(ray.intersectObjects(near).length, `${degrees}° at ${side * x} m`).toBeGreaterThan(0);
        }
      }
      const swept = nearSize();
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
  it('splits its ailerons up and down as the speedbrake, keeps the stowed wheels in sight and folds back clean', async () => {
    const data = await readFile(new URL('../assets/models/a10c.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    try {
      const rig = bindJetRig(scene)!;
      const part = (name: string) => scene.getObjectByName(PropertyBinding.sanitizeNodeName(name))!;
      const bounds = (name: string) => { scene.updateMatrixWorld(true); return new Box3().setFromObject(part(name), true); };
      const sides = ['port', 'starboard'], halves = sides.flatMap(s => [`deceleron.${s}.upper`, `deceleron.${s}.lower`]);
      const closed = { gear: 0, flaps: 0, speedbrake: 0, hook: 0, fold: 0 };
      rig.apply(closed);
      const before = new Map(halves.map(n => [n, bounds(n)])), clean = new Box3().setFromObject(scene, true);
      // Half a wheel shows under each pod when the gear is up; the nose leg goes away entirely.
      for (const side of sides) {
        expect(part('gear.' + side).visible).toBe(true);
        expect(bounds('gear.' + side).min.y).toBeLessThan(-1.3); expect(bounds('gear.' + side).min.y).toBeGreaterThan(-1.55);
      }
      expect(part('gear.nose').visible).toBe(false);
      rig.apply({ gear: 1, flaps: 0, speedbrake: 1, hook: 0, fold: 0 });
      for (const side of sides) {
        const upper = `deceleron.${side}.upper`, lower = `deceleron.${side}.lower`;
        expect(bounds(upper).max.y).toBeGreaterThan(before.get(upper)!.max.y + 0.5);
        expect(bounds(lower).min.y).toBeLessThan(before.get(lower)!.min.y - 0.5);
      }
      expect(part('gear.nose').visible).toBe(true);
      rig.apply(closed);
      const after = new Box3().setFromObject(scene, true);
      expect(after.min.distanceTo(clean.min) + after.max.distanceTo(clean.max)).toBeLessThan(1e-5);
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

describe.each(['su27', 'su33', 'j11a'])('%s dorsal brake', id => {
  it('shows both the outer skin and lining when raised', async () => {
    const data = await readFile(new URL(`../assets/models/${id}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    try {
      bindJetRig(scene)!.apply({ gear: 0, flaps: 0, speedbrake: 1, hook: 0, fold: 0 });
      const brake = scene.getObjectByName(PropertyBinding.sanitizeNodeName('speedbrake.dorsal'))!;
      const centre = new Box3().setFromObject(brake, true).getCenter(new Vector3());
      const normal = new Vector3(0, 1, 0).applyQuaternion(brake.quaternion);
      for (const side of [-1, 1]) {
        const ray = new Raycaster(centre.clone().addScaledVector(normal, side), normal.clone().multiplyScalar(-side));
        expect(ray.intersectObject(brake, true).length).toBeGreaterThan(0);
      }
    } finally {
      scene.traverse(o => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    }
  });
});

/** Every jet's file carries its own gear, flaps, brake and hook. */
describe.each(Object.keys(JET_DIMENSIONS) as AircraftId[])('bundled %s exterior rig', id => {
  it('has the app\'s length and span, stands on its wheels, and moves every part the right way', async () => {
    const data = await readFile(new URL(`../assets/models/${id}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    const rig = bindJetRig(scene)!;
    const spec = getJetModel(id).parts!;
    const expected = new Set(spec.list.map(p => ({ gearLeg: 'gear', gearDoor: 'gear', flaps: 'flaps', brake: 'speedbrake', hook: 'hook' })[p.drive]));
    if (id === 'su33' || id === 'fa18c') expected.add('fold');
    expect(rig.drives).toEqual(expected);
    const nodes: { name: string; drive: string; node: Object3D }[] = [];
    scene.traverse(node => { if (node.userData.fox3_drive) nodes.push({ name: node.name, drive: node.userData.fox3_drive, node }); });
    const visible = () => {
      scene.updateMatrixWorld(true);
      const box = new Box3();
      scene.traverseVisible(o => { if (o instanceof Mesh) box.expandByObject(o, true); });
      return box;
    };
    rig.apply({ gear: 0, flaps: 0, speedbrake: 0, hook: 0, fold: 0 });
    const clean = visible(), size = clean.getSize(new Vector3());
    expect(size.z).toBeCloseTo(JET_DIMENSIONS[id].length, 1);
    expect(Math.abs(size.x - JET_DIMENSIONS[id].span)).toBeLessThan(0.1);
    const bounds = (n: Object3D) => { scene.updateMatrixWorld(true); return new Box3().setFromObject(n, true); };
    const closed = new Map(nodes.map(n => [n, bounds(n.node)]));
    rig.apply({ gear: 1, flaps: 1, speedbrake: 1, hook: 1, fold: 1 });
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
