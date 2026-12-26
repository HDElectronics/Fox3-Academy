/** The HARM in flight: library exterior over the code-drawn stand-in, the lost look on both, and cleanup. */
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { Box3, Color, Mesh, Vector3, type Material } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Palette } from '../../render/palette';

const state = vi.hoisted(() => ({ ready: null as (() => void) | null, length: 4.17, material: undefined as unknown, disposed: 0 }));
vi.mock('../../render/assets', async () => {
  const { Group, Box3, Vector3 } = await import('three');
  class AssetVisual extends Group {
    constructor(readonly assetId: string, options: { onReady?: (v: AssetVisual) => void }) { super(); state.ready = () => options.onReady?.(this); }
    get bounds() { return new Box3(new Vector3(-.4, -.4, -state.length / 2), new Vector3(.4, .4, state.length / 2)); }
    setMaterial(m: Material | null) { state.material = m; }
    override dispose() { state.disposed++; }
  }
  return { AssetVisual };
});
import { HARM_LENGTH_M, buildHarm, disposeHarm, modelRig, setHarmLost } from './models';

const palette = new Proxy({}, { get: () => new Color(0.5, 0.5, 0.5) }) as Palette;

describe('HARM in flight', () => {
  it('keeps the stand-in until the exterior is ready, then shows it at the same length', () => {
    state.length = 2;
    const onReady = vi.fn(), harm = buildHarm(palette, { onReady }), rig = modelRig(harm)!;
    expect(rig.fallback.visible).toBe(true);
    state.ready?.();
    expect(rig.fallback.visible).toBe(false);
    expect(rig.asset!.scale.x * state.length).toBeCloseTo(HARM_LENGTH_M, 6);
    expect(onReady).toHaveBeenCalledTimes(1);
    disposeHarm(harm);
    expect(state.disposed).toBe(1);
  });
  it('keeps the stand-in when the file has no length', () => {
    state.length = 0;
    const harm = buildHarm(palette);
    state.ready?.();
    expect(modelRig(harm)!.fallback.visible).toBe(true);
    disposeHarm(harm);
  });
  it('shows a HARM that lost its target grey and see-through, exterior and stand-in alike, and back', () => {
    const harm = buildHarm(palette), rig = modelRig(harm)!;
    const mesh = rig.fallback.children[0] as Mesh;
    setHarmLost(harm, true);
    expect(state.material).toBe(rig.alt);
    expect(mesh.material).toBe(rig.alt);
    setHarmLost(harm, false);
    expect(state.material).toBeNull();
    expect(mesh.material).toBe(rig.mats);
    disposeHarm(harm);
  });
  it('ships a file of the taught length, centred, nose toward −z', async () => {
    const data = await readFile(new URL('../../assets/models/agm88c.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    const box = new Box3().setFromObject(scene, true), size = box.getSize(new Vector3());
    expect(size.z).toBeCloseTo(HARM_LENGTH_M, 2);
    expect(box.min.z).toBeCloseTo(-HARM_LENGTH_M / 2, 2);
    // The nose is the narrow end: nothing wide in the first tenth of the length.
    const front = new Box3(), p = new Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const at = o.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld); if (p.z < box.min.z + 0.4) front.expandByPoint(p); }
    });
    expect(front.getSize(new Vector3()).x).toBeLessThan(0.26);
  });
});
