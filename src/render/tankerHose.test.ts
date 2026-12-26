import { describe, expect, it } from 'vitest';
import { Box3, Color, Vector3 } from 'three';
import { BASKET, basketGeometry } from './flightOps/basket';
import { HoseTube } from './flightOps/hose';

describe('refuelling hose and basket', () => {
  it('paints each hose piece in its own colour', () => {
    const tube = new HoseTube(2, 4, 0.1), red = new Color(1, 0, 0), green = new Color(0, 1, 0);
    tube.set([{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 2 }], i => (i ? green : red));
    const c = tube.geometry.getAttribute('color'), p = tube.geometry.getAttribute('position');
    expect([c.getX(7), c.getY(7), c.getX(8), c.getY(8)]).toEqual([1, 0, 0, 1]);
    expect(p.getZ(7)).toBeCloseTo(1, 9); expect(p.getZ(8)).toBeCloseTo(1, 9);
    expect(Math.hypot(p.getX(3), p.getY(3))).toBeCloseTo(0.1, 6);
    expect(() => tube.set([{ x: 0, y: 0, z: 0 }], () => red)).toThrow(/points/);
    tube.dispose();
  });

  it('builds the basket with the hose end at the origin and the open mouth aft', () => {
    const { frame, ring } = basketGeometry();
    const mouth = new Box3().setFromBufferAttribute(ring.getAttribute('position') as never), size = mouth.getSize(new Vector3());
    expect(mouth.min.z).toBeGreaterThan(BASKET.lengthM / 2);
    expect(mouth.max.z).toBeCloseTo(BASKET.lengthM, 1);
    expect(size.x).toBeGreaterThan(BASKET.mouthR * 2);
    expect(size.x).toBeLessThan(BASKET.mouthR * 2 + 0.1);
    const ribs = new Box3().setFromBufferAttribute(frame.getAttribute('position') as never);
    expect(ribs.min.z).toBeLessThan(0);
    expect(ribs.max.z).toBeLessThanOrEqual(BASKET.lengthM);
    frame.dispose(); ring.dispose();
  });
});
