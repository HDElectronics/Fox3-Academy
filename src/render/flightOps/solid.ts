/** Small solid-modelling helper: collects flat-shaded triangles per material key and merges them into one geometry each. */
import { BufferAttribute, BufferGeometry } from 'three';

export type P3 = readonly [number, number, number];

export class Solid<K extends string> {
  private readonly tris = new Map<K, number[]>();

  tri(k: K, a: P3, b: P3, c: P3): void {
    let t = this.tris.get(k);
    if (!t) this.tris.set(k, (t = []));
    t.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }
  /** Four corners in order round the face; counter-clockwise seen from outside. */
  quad(k: K, a: P3, b: P3, c: P3, d: P3): void { this.tri(k, a, b, c); this.tri(k, a, c, d); }

  /**
   * Box centred on (x, z) with its foot at y, turned by `yaw` (radians, counter-clockwise from above). `top` scales the
   * roof's width and depth (a tapered house); `sides`, `roof` name the materials.
   */
  box(k: K, x: number, y: number, z: number, w: number, h: number, d: number, o: { yaw?: number; top?: number; roof?: K } = {}): void {
    const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0), t = o.top ?? 1;
    const at = (px: number, py: number, pz: number): P3 => [x + px * c + pz * s, py, z - px * s + pz * c];
    const lo = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([i, j]) => at(i * w / 2, y, j * d / 2));
    const hi = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([i, j]) => at(i * w / 2 * t, y + h, j * d / 2 * t));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(k, lo[i]!, lo[j]!, hi[j]!, hi[i]!); }
    this.quad(o.roof ?? k, hi[0]!, hi[1]!, hi[2]!, hi[3]!);
  }

  /** Upright cylinder or cone (n sides), foot at y. */
  tube(k: K, x: number, y: number, z: number, r0: number, r1: number, h: number, n = 8, roof: K = k): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const p = (t: number, r: number, py: number): P3 => [x + Math.cos(t) * r, py, z - Math.sin(t) * r];
      this.quad(k, p(a, r0, y), p(b, r0, y), p(b, r1, y + h), p(a, r1, y + h));
      if (r1 > 0) this.tri(roof, [x, y + h, z], p(a, r1, y + h), p(b, r1, y + h));
    }
  }

  /** Wheel on an axle along x: radius r, width w, foot at y. */
  wheel(k: K, x: number, y: number, z: number, r: number, w: number, n = 10): void {
    const p = (i: number, side: number): P3 => { const a = (i / n) * Math.PI * 2; return [x + side * w / 2, y + r + Math.sin(a) * r, z + Math.cos(a) * r]; };
    for (let i = 0; i < n; i++) {
      this.quad(k, p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1));
      this.tri(k, [x + w / 2, y + r, z], p(i + 1, 1), p(i, 1));
      this.tri(k, [x - w / 2, y + r, z], p(i, -1), p(i + 1, -1));
    }
  }

  /** Flat strip on the ground from (x0, z0) to (x1, z1), `w` wide, at height y, facing up. */
  strip(k: K, x0: number, z0: number, x1: number, z1: number, w: number, y: number): void {
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    this.quad(k, [x0 - nx, y, z0 - nz], [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz]);
  }

  get triangles(): number { let n = 0; for (const t of this.tris.values()) n += t.length / 9; return n; }

  /** One flat-shaded geometry per material key. */
  build(): Map<K, BufferGeometry> {
    const out = new Map<K, BufferGeometry>();
    for (const [k, t] of this.tris) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(t), 3));
      g.computeVertexNormals(); // unshared corners: flat faces
      g.computeBoundingSphere();
      out.set(k, g);
    }
    return out;
  }
}
