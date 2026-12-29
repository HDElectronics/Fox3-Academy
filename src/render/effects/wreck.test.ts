import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { velocityAt, wreckAt, wreckContact } from './wreck';

it('uses the last flying pair for a stopped recording and stays finite for one frame', () => {
  const velocity = new Vector3();
  velocityAt(velocity,[0,.25,.5,1],[0,15,60,0,15,10,0,15,10,0,15,10],0);
  expect(velocity.z).toBe(-200);
  expect(velocityAt(velocity,[0],[0,15,60],0).length()).toBe(0);
});

it('ends a low wreck at the first surface along the arc, including on sloping terrain', () => {
  const p = new Vector3(0,40,0), v = new Vector3(180,0,-90);
  const terrain = (x: number) => 20+.07*x;
  const land = wreckContact(p,v,50,true,terrain)!;
  expect(land.kind).toBe('bomb');
  expect(land.y).toBeCloseTo(terrain(land.x));
  expect(wreckAt(new Vector3(),p,v,land.t0-50).distanceTo(land)).toBeLessThan(.02);
  const sea = wreckContact(p,v,50,false,()=>0)!;
  expect(sea.kind).toBe('water');
  expect(sea.t0).toBeGreaterThan(land.t0);
  expect(sea.y).toBe(0);
});

it('keeps a high wreck airborne until the same surface crossing on a late seek', () => {
  const p = new Vector3(0,9000,0), v = new Vector3(205,-28,-70);
  const sea = wreckContact(p,v,50,false,()=>0)!;
  expect(sea.t0).toBeGreaterThan(90);
  const age = sea.t0-50;
  expect(wreckAt(new Vector3(),p,v,age-.01).y).toBeGreaterThan(0);
  expect(wreckAt(new Vector3(),p,v,age).distanceTo(sea)).toBeLessThan(.03);
  expect(wreckContact(p,v,50,false,()=>0)).toEqual(sea);
});
