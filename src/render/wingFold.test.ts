import { readFile } from 'node:fs/promises';
import { Box3, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PropertyBinding, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { SHIPS } from '../data/ships';
import { meshStats } from './assetStats';
import { shipToLanding } from './flightOps/carrier';
import { parkingSpots } from './flightOps/carrierShape';
import { ParkedJets } from './flightOps/parkedJets';
import { bindJetRig } from './jetRig';
import { JetMesh } from './jets';
import type { Palette } from './palette';

const palette = new Proxy({}, { get: () => new Color() }) as Palette;

// Original file spans and approximate deck widths (photo and dimension sources in painted/notes/<id>.json).
describe.each([
  { id: 'su33', carrier: 'kuznetsov', spread: 14.70, folded: 7.4, rise: 3.2 },
  { id: 'fa18c', carrier: 'cvn', spread: 12.30, folded: 8.38, rise: 2.1 },
] as const)('$id deck fold', ({ id, carrier, spread, folded, rise }) => {
  it('raises the outer panels and their rails, closes the cut when spread and clears the landing area', async () => {
    const data = await readFile(new URL(`../assets/models/${id}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    try {
      scene.getObjectByName('far')!.visible = false;
      const rig = bindJetRig(scene)!;
      const pose = (fold: number) => {
        rig.apply({ gear: 1, hook: 0, flaps: 0, speedbrake: 0, fold });
        return meshStats(scene).size.x;
      };
      const part = (name: string) => scene.getObjectByName(PropertyBinding.sanitizeNodeName(name))!;
      expect(pose(0)).toBeCloseTo(spread, 2);
      for (const side of ['port', 'starboard']) {
        const wing = part('wing.fold.' + side);
        const panel = new Box3().setFromObject(wing, true);
        expect(Math.max(-panel.min.x, panel.max.x)).toBeCloseTo(spread / 2, 2);
        for (const dx of [-.02, 0, .02]) {
          const ray = new Raycaster(new Vector3(wing.position.x + dx, 4, wing.position.z + 1), new Vector3(0, -1, 0));
          expect(ray.intersectObjects(scene.children.filter(o => o.visible)).length).toBeGreaterThan(0);
        }
      }
      const halfway = pose(.5);
      expect(halfway).toBeGreaterThan(folded);
      expect(halfway).toBeLessThan(spread);
      expect(pose(1)).toBeCloseTo(folded, 0);
      for (const side of ['port', 'starboard']) {
        const panel = new Box3().setFromObject(part('wing.fold.' + side), true);
        expect(panel.max.y).toBeGreaterThan(rise);
        expect(panel.min.y).toBeGreaterThan(-.4);
        if (id === 'su33') expect(new Box3().setFromObject(part('tailplane.fold.' + side), true).max.y).toBeGreaterThan(1);
        expect(part('flap.' + side).quaternion.w).toBeCloseTo(1);
      }
      const ship = SHIPS[carrier], p = new Vector3();
      for (const spot of parkingSpots(carrier)) {
        const deck = new Matrix4().makeRotationY(-spot.heading).setPosition(spot.x, spot.y, spot.z);
        let clearance = Infinity;
        scene.traverseVisible(o => {
          if (!(o instanceof Mesh)) return;
          const m = deck.clone().multiply(o.matrixWorld), pos = o.geometry.getAttribute('position');
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(m);
            clearance = Math.min(clearance, shipToLanding(-p.z, p.x, ship.angledDeckDeg.value).v);
          }
        });
        expect(clearance).toBeGreaterThan(ship.landingAreaWidthM / 2 + 1);
      }
      expect(pose(0)).toBeCloseTo(spread, 2);
    } finally {
      scene.traverse(o => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
      });
    }
  });

  it('parks folded at distance and in the shadow without changing a shared launch jet', () => {
    const jet = new JetMesh(id, 'neutral', palette), shade = new MeshBasicMaterial();
    const row = new ParkedJets(id, parkingSpots(carrier), palette, shade);
    try {
      const airframe = jet.model.folded!;
      const stamped = (o: unknown) => o instanceof InstancedMesh && o.geometry === airframe;
      expect(row.children.some(g => g.visible && g.children.some(stamped))).toBe(true);
      expect(row.shadows.children.some(stamped)).toBe(true);
      expect(jet.config.fold).toBe(0);
      expect(meshStats(jet).size.x).toBeGreaterThan(spread * .95);
      jet.setConfig({ fold: 2 });
      expect(jet.config.fold).toBe(1);
      expect(meshStats(jet).size.x).toBeCloseTo(folded, 0);
    } finally { row.dispose(); jet.dispose(); shade.dispose(); }
  });
});
