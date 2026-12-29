import { readFile, stat } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Raycaster, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetFileId, assetUrl, unpackModel, type AssetId } from './assetRegistry';
import { packModel } from '../../vite.config';
import { AIRCRAFT } from '../data/aircraft';
import { MISSILES } from '../data/missiles';
import { AG_WEAPONS } from '../data/agWeapons';
import { SAMS } from '../data/sams';

/** Share of the skin (by area) with a corner normal more than 45 degrees off its own face: seen as dark smears. */
function misShaded(root: Object3D): number {
  root.updateMatrixWorld(true);
  const p = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), face = new Vector3(), e = new Vector3();
  let bad = 0, all = 0;
  root.traverse(o => {
    if (!(o instanceof Mesh)) return;
    const pos = o.geometry.getAttribute('position'), nor = o.geometry.getAttribute('normal'), index = o.geometry.index!;
    for (let t = 0; t < index.count; t += 3) {
      const at = [0, 1, 2].map(k => index.getX(t + k));
      p.forEach((v, k) => v.fromBufferAttribute(pos, at[k]!).applyMatrix4(o.matrixWorld));
      face.subVectors(p[1]!, p[0]!).cross(e.subVectors(p[2]!, p[0]!));
      const area = face.length();
      if (area < 1e-9) continue;
      face.divideScalar(area);
      all += area;
      if (at.some(i => n.fromBufferAttribute(nor, i).transformDirection(o.matrixWorld).dot(face) < Math.SQRT1_2)) bad += area;
    }
  });
  return bad / all;
}

interface Record { id: AssetId; category: string; sha256: string }
const records = JSON.parse(await readFile(new URL('../assets/models/manifest.json', import.meta.url), 'utf8')) as Record[];
describe('production exterior files', () => {
  it('covers the app catalogs and generic ground classes with bundled URLs', () => {
    const ids = new Set(records.map(r => r.id));
    const expected = [...Object.keys(AIRCRAFT), 'su25t', ...Object.keys(MISSILES), ...Object.keys(AG_WEAPONS).filter(id => id !== 'gun25t' && id !== 'gau8'), ...Object.keys(SAMS), ...Object.keys(SAMS).map(id => id + '-missile'), 'r60', 'tgp', 'gbu38', 'tank', 'apc', 'truck', 'bunker', 'building', 'sam-site', 'aaa']
      .map(id => assetFileId(id as AssetId));
    const sceneOnly: AssetId[] = ['sa6-str', 'sa6-tel', 'sa8', 'sa11-sr', 'sa11-cp', 'sa10-sr', 'sa10-tr', 'il78m', 'kc135', 'kc130', 'agm88c'];
    expect(ids).toEqual(new Set([...expected, ...sceneOnly.filter(id => ids.has(id))]));
    // Cannon rounds are tracers, not standalone store models.
    expect(assetUrl('gau8')).toBeUndefined();
    for (const id of ['agm65d', 'agm65h', 'agm65l'] as const) expect(assetUrl(id)).toBe(assetUrl('agm65'));
    expect(records.length).toBe(ids.size);
    for (const record of records) expect(assetUrl(record.id)).toBeTruthy();
  });
  for (const record of records) it(`${record.id} loads finite, bounded geometry without external resources`, async () => {
    const data = await readFile(new URL(`../assets/models/${record.id}.glb`, import.meta.url));
    const packed = packModel(data);
    const restored = await unpackModel(new Response(new Uint8Array(packed)));
    expect(Buffer.from(restored).equals(data), 'lossless delivery').toBe(true);
    const jsonLength = data.readUInt32LE(12);
    const gltf = JSON.parse(data.subarray(20, 20 + jsonLength).toString()) as { buffers: { uri?: string }[]; images?: unknown[] };
    expect(gltf.buffers.every(b => !b.uri)).toBe(true);
    expect(gltf.images ?? []).toHaveLength(0);
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    if (record.category === 'aircraft') expect(misShaded(scene)).toBeLessThan(0.08);
    let meshes = 0, triangles = 0;
    const painted = !!scene.userData.painted, limit = painted ? { aircraft: 48000, ground: 34000, missile: 3400, store: 3400 }[record.category]! : record.category === 'missile' || record.category === 'store' ? 1800 : 60000;
    if (painted) {
      let bytes = data.byteLength;
      for (const k of ['color', 'height', 'orm']) {
        const size = (await stat(new URL(`../assets/models/${record.id}-${k}.webp`, import.meta.url))).size;
        expect(size).toBeGreaterThan(500);
        bytes += size;
        if (k !== 'height') {
          const small = (await stat(new URL(`../assets/models/small/${record.id}-${k}.webp`, import.meta.url))).size;
          expect(small).toBeGreaterThan(0);
          expect(small).toBeLessThan(size);
        }
      }
      const kb = { aircraft: 2600, ground: 1600, missile: 240, store: 240 }[record.category]!;
      expect(bytes).toBeLessThanOrEqual(kb * 1000);
      const far = scene.getObjectByName('far') as Mesh;
      expect(far).toBeInstanceOf(Mesh);
      expect(far.geometry.index!.count / 3).toBeLessThanOrEqual({ aircraft: 3000, ground: 2400, missile: 400, store: 400 }[record.category]!);
      expect(far.geometry.getAttribute('uv').normalized).toBe(true);
    }
    const box = new Box3().setFromObject(scene, true), size = box.getSize(new Vector3());
    expect(size.toArray().every(x => Number.isFinite(x) && x > 0)).toBe(true);
    expect(Math.max(...size.toArray())).toBeLessThan(60);
    if (record.category === 'ground') expect(box.min.y).toBeCloseTo(0, 3);
    scene.traverse(o => {
      if (!(o instanceof Mesh) || o.name === 'far') return;
      meshes++;
      const positions = o.geometry.getAttribute('position');
      expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
      // glTF reads a missing paint colour as pure white: the Hornet once shipped that way.
      expect(Math.min(...(o.material as MeshStandardMaterial).color.toArray()), o.name).toBeLessThan(0.98);
      triangles += (o.geometry.index?.count ?? positions.count) / 3;
      o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    expect(meshes).toBeLessThanOrEqual(18);
    expect(triangles).toBeLessThanOrEqual(limit);
    // Missiles and stores are drawn many at a time and mostly small.
    if (record.category === 'missile' || record.category === 'store') expect(data.byteLength).toBeLessThan((painted ? 80 : 45) * 1024);
  });

  it('keeps a solid belt under both sides of the distant tank', async () => {
    const data = await readFile(new URL('../assets/models/tank.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    scene.updateMatrixWorld(true);
    const far = scene.getObjectByName('far')!;
    // At a wheel centre the broadside should never look through to the landscape.
    for (const side of [-1, 1]) for (let z = -.9; z < 3.4; z += .21) {
      const ray = new Raycaster(new Vector3(side * 3, .38, z), new Vector3(-side, 0, 0), 0, 2);
      expect(ray.intersectObject(far).length).toBeGreaterThan(0);
    }
  });

  // The world views stretch a missile to MISSILES' length: a file of another length would come out fat or thin.
  for (const id of Object.keys(MISSILES) as (keyof typeof MISSILES)[]) it(`${id} has the length and body diameter of its data record`, async () => {
    const data = await readFile(new URL(`../assets/models/${id}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    scene.updateMatrixWorld(true);
    const { lengthM, diameterM } = MISSILES[id];
    const box = new Box3().setFromObject(scene, true);
    expect(box.max.z - box.min.z).toBeCloseTo(lengthM, 2);
    // Look at the body between the fins (which stand at 45 degrees) and the ridges and hangers (at 0 and 90).
    const from = new Vector3(Math.cos(Math.PI / 8), Math.sin(Math.PI / 8), 0);
    let widest = 0;
    for (let k = 0.05; k < 0.9; k += 0.025) {
      const at = from.clone().multiplyScalar(2).setZ(box.min.z + k * lengthM);
      const hit = new Raycaster(at, from.clone().negate()).intersectObject(scene, true)[0];
      if (hit) widest = Math.max(widest, 2 * Math.hypot(hit.point.x, hit.point.y));
    }
    expect(widest / diameterM).toBeGreaterThan(0.96);
    expect(widest / diameterM).toBeLessThan(1.04);
  });
});
