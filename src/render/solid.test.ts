import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Solid } from './flightOps/solid';

/** Every face of a convex part must look away from its middle, or it is invisible from outside. */
function facesOut(build: (s: Solid<'a'>) => void, middle: Vector3): boolean {
  const s = new Solid<'a'>(); build(s);
  const p = s.build().get('a')!.getAttribute('position'), n = s.build().get('a')!.getAttribute('normal'), v = new Vector3(), m = new Vector3();
  for (let i = 0; i < p.count; i++) if (m.fromBufferAttribute(n, i).dot(v.fromBufferAttribute(p, i).sub(middle)) < -1e-6) return false;
  return true;
}

describe('Solid', () => {
  it('builds boxes, tubes and wheels with their faces outward', () => {
    expect(facesOut(s => s.box('a', 3, 1, -2, 4, 2, 6, { yaw: 0.7, top: 0.8 }), new Vector3(3, 2, -2))).toBe(true);
    expect(facesOut(s => s.tube('a', 1, 0, 5, 2, 1, 3), new Vector3(1, 1, 5))).toBe(true);
    expect(facesOut(s => s.wheel('a', 1, 0, 5, 0.4, 0.3), new Vector3(1, 0.4, 5))).toBe(true);
  });
});
