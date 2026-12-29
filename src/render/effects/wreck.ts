import { Vector3 } from 'three';
import { burst, type Burst, type Point } from './burst';

/** Display-only arc, in metres. The jet, camera and every piece of its smoke use the same path. */
export function wreckAt(out: Vector3, pos: Point, vel: Point, age: number): Vector3 {
  const d = .35*Math.log1p(2.7*age);
  return out.set(pos.x+vel.x*d,pos.y+vel.y*d-4.6*age*age,pos.z+vel.z*d);
}

/** Resolve surface contact once from the keyframed arc, never from the last drawn frame. */
export function wreckContact(pos: Point, vel: Point, t0: number, land: boolean,
  height: (x: number,z: number) => number): Burst | null {
  const p = new Vector3();
  const above = (t: number) => {
    wreckAt(p,pos,vel,t);
    return p.y-height(p.x,p.z);
  };
  let hi = 0;
  // Keep sampling the same arc through the entire descent, even for a kill
  // high above the terrain. Bound the search for invalid terrain providers.
  while (above(hi) > 0) {
    if (hi >= 120) return null;
    hi += .25;
  }
  let lo = Math.max(0,hi-.25);
  for (let i=0; i<12; i++) {
    const mid = (lo+hi)*.5;
    if (above(mid)>0) lo = mid;
    else hi = mid;
  }
  wreckAt(p,pos,vel,hi);
  p.y = height(p.x,p.z);
  return burst(land ? 'bomb' : 'water',p,t0+hi);
}

/** Freeze the last flying sample pair even when later recording frames hold a
 * stopped aircraft or extrapolate its old path. A single sample is stationary. */
export function velocityAt(out: Vector3, times: ArrayLike<number>, points: ArrayLike<number>, index: number): Vector3 {
  if (times.length<2) return out.setScalar(0);
  const k = Math.min(times.length-2,Math.max(0,index)), i = k*3;
  const dt = times[k+1]-times[k];
  if (dt <= 0) return out.setScalar(0);
  return out.set(points[i+3]-points[i],points[i+4]-points[i+1],points[i+5]-points[i+2]).divideScalar(dt);
}
