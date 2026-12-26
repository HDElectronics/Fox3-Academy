/**
 * The refuelling hose as a real tube, so it grows toward the eye like everything else in the 3D view. A screen-space
 * line in its core (tanker.ts) keeps it visible from far away. Colours come per point; no hose dynamics.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Vector3, type Color } from 'three';
import type { XYZ } from '../units';

/** Drawing value, metres. */
export const HOSE_RADIUS_M = 0.045;

const t = new Vector3(), u = new Vector3(), v = new Vector3(), up = new Vector3(0, 1, 0);

export class HoseTube extends Mesh<BufferGeometry, MeshStandardMaterial> {
  /** A tube of `segments` pieces, each with its own colour: every piece has its own two rings. */
  constructor(readonly segments: number, readonly sides = 8, readonly radius = HOSE_RADIUS_M) {
    const count = segments * 2 * sides, g = new BufferGeometry();
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, new BufferAttribute(new Float32Array(count * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < segments; i++) for (let k = 0; k < sides; k++) {
      const a = i * 2 * sides + k, b = i * 2 * sides + (k + 1) % sides;
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
    g.setIndex(index);
    super(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }));
    this.name = 'flightOps:hoseTube';
    // The scene is one unit per kilometre and the tube moves every frame: no bounding sphere to keep.
    this.frustumCulled = false;
  }

  /** Lay the tube through segments + 1 points; `colour(i)` paints the piece from point i to i + 1. */
  set(at: readonly XYZ[], colour: (segment: number) => Color): void {
    if (at.length !== this.segments + 1) throw new Error(`Hose needs ${this.segments + 1} points, got ${at.length}`);
    const { position, normal, color } = this.geometry.attributes as Record<string, BufferAttribute>;
    for (let n = 0, i = 0; i < this.segments; i++) {
      const c = colour(i);
      for (const p of [i, i + 1]) {
        const a = at[Math.max(0, p - 1)]!, b = at[Math.min(this.segments, p + 1)]!, o = at[p]!;
        t.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
        u.crossVectors(up, t).normalize();
        v.crossVectors(t, u);
        for (let k = 0; k < this.sides; k++, n++) {
          const w = (k / this.sides) * Math.PI * 2, cu = Math.cos(w), cv = Math.sin(w);
          const x = u.x * cu + v.x * cv, y = u.y * cu + v.y * cv, z = u.z * cu + v.z * cv;
          normal!.setXYZ(n, x, y, z);
          position!.setXYZ(n, o.x + x * this.radius, o.y + y * this.radius, o.z + z * this.radius);
          color!.setXYZ(n, c.r, c.g, c.b);
        }
      }
    }
    for (const a of [position!, normal!, color!]) a.needsUpdate = true;
  }

  override dispose(): void { this.geometry.dispose(); this.material.dispose(); }
}
