/** Conifers as scenery: a trunk and two crowns per tree, three instanced draws for any number of trees. Metres. */
import { ConeGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Material } from 'three';
import { patchHaze, type AtmosphereUniforms } from './atmosphere';
import type { Palette } from './palette';
import { ORDER } from './shared';

/** x, z and size factor (1 = 13 m) of each tree. */
export type TreeSpot = readonly [number, number, number];

export class Woods extends Group {
  /** Flattened copies for castShadow.ts (empty without a shadow material). */
  readonly shadows = new Group();
  private readonly own: { dispose(): void }[] = [];

  constructor(spots: readonly TreeSpot[], palette: Palette, atmosphere?: AtmosphereUniforms, shadow?: Material) {
    super();
    this.name = 'woods';
    const mat = (m: MeshStandardMaterial) => { if (atmosphere) patchHaze(m, atmosphere, 'woods'); this.own.push(m); return m; };
    const crown = mat(new MeshStandardMaterial({ color: palette.forest.clone().multiplyScalar(0.92), roughness: 0.95 }));
    const trunk = mat(new MeshStandardMaterial({ color: palette.soil.clone().lerp(palette.dark, 0.5), roughness: 0.95 }));
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
    for (const [r, h, y, n, material] of [[0.5, 3, 0, 5, trunk], [4.2, 8, 2.2, 7, crown], [3, 6.5, 6.4, 7, crown]] as const) {
      const g = new ConeGeometry(r, h, n, 1).translate(0, h / 2 + y, 0), mesh = new InstancedMesh(g, material, spots.length);
      spots.forEach(([x, z, k], i) => mesh.setMatrixAt(i, m.compose(new Vector3(x, 0, z), q.setFromAxisAngle(up, i * 1.7), new Vector3(k, k, k))));
      mesh.computeBoundingSphere();
      this.own.push(g, mesh);
      this.add(mesh);
      if (!shadow || material !== crown) continue;
      const s = new InstancedMesh(g, shadow, spots.length);
      s.instanceMatrix.copy(mesh.instanceMatrix);
      s.renderOrder = ORDER.shadows; s.frustumCulled = false;
      this.own.push(s);
      this.shadows.add(s);
    }
  }

  override dispose(): void {
    for (const o of this.own) o.dispose();
    this.removeFromParent(); this.shadows.removeFromParent();
  }
}
