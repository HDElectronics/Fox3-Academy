/** Conifers as scenery: a trunk and two crowns per tree, three instanced draws for any number of trees. Metres. */
import { Color, ConeGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Material } from 'three';
import { patchHaze, type AtmosphereUniforms } from './atmosphere';
import type { Palette } from './palette';
import { terrainRandom } from './terrain/heightmap';
import { graphicsLevel } from './graphics';
import { ORDER } from './shared';

/** Ragged tiers narrow towards the tip. Keep the trunk and every crown in instanced draws. */
export function crownGeometry(radius: number, height: number, bottom: number) {
  if (graphicsLevel() === 'low') return new ConeGeometry(radius, height, 6).translate(0, height / 2 + bottom, 0);
  const g = new ConeGeometry(radius, height, 9, 6, true);
  const p = g.getAttribute('position'), rand = terrainRandom(438);
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i / 10);
    const k = (row % 2 ? 1.24 : .82) * (.85 + .29 * rand());
    if (i % 10 === 9) p.setXYZ(i, p.getX(i - 9), p.getY(i - 9), p.getZ(i - 9));
    else p.setXYZ(i, p.getX(i) * k, p.getY(i) + (row ? (rand() - .5) * .16 * height : 0), p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g.translate(0, height / 2 + bottom, 0);
}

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
      const g = material === crown ? crownGeometry(r, h, y) : new ConeGeometry(r, h, n).translate(0, h / 2 + y, 0);
      const mesh = new InstancedMesh(g, material, spots.length), rand = terrainRandom(461);
      spots.forEach(([x, z, k], i) => {
        const width = k * (.75 + .53 * rand());
        mesh.setMatrixAt(i, m.compose(new Vector3(x, 0, z), q.setFromAxisAngle(up, i * 1.7), new Vector3(width, k, width)));
        if (material === crown) mesh.setColorAt(i, new Color(1, .94 + rand() * .22, .86 + rand() * .16).multiplyScalar(.62 + rand() * .67 + .04 * y));
      });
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
