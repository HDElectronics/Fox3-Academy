import { Vector3 } from 'three';
import { UNIT_PER_M } from '../units';
import type { CountermeasureLike } from '../tactical';
import type { Stage } from '../stage';
import { Cloud, Kind } from './cloud';
import { random, type Point } from './burst';

const at = new Vector3();
function pixel(stage: Stage, pos: Point): number {
  return 1 / (UNIT_PER_M*stage.pxPerUnit(at.copy(pos).multiplyScalar(UNIT_PER_M).distanceTo(stage.camera.position)));
}

export function countermeasure(stage: Stage, cloud: Cloud, c: CountermeasureLike, t: number): void {
  const age = t-c.t0;
  if (age < 0 || age >= c.life) return;
  const k = age/c.life, seed = c.t0%1, {x,y,z} = c.pos, m = pixel(stage,c.pos);
  if (c.kind === 'chaff') {
    const a = (1-k)**1.4*Math.min(1,age*4), r = Math.max(3+20*Math.sqrt(k),m*(2+4*Math.sqrt(k)));
    cloud.put(Kind.White,x,y,z,r,a*.41,0,seed+k);
    for (let i=0; i<(m<2 ? 23 : 5); i++) {
      const dx = random(seed,i)-.5, dy = random(seed,i+30)-.5, dz = random(seed,i+60)-.5;
      const glint = Math.max(0,Math.sin(age*23+i*4.76));
      cloud.put(Kind.Metal,x+dx*r*1.6,y+dy*r,z+dz*r*1.6,Math.max(.19,m*1.55),a,glint**4,seed);
    }
    return;
  }
  const a = (1-k)**.7;
  for (let i=9; i>0; i--) {
    const d = i/9, dt = Math.min(age,.89)*d;
    cloud.put(Kind.White,x-c.vel.x*dt,y-c.vel.y*dt+dt*9,z-c.vel.z*dt,Math.max(1+d*4,m*(1+d*3)),
      a*(1-d)*.35,0,seed+d+k,c.vel.x*.045,c.vel.y*.045,c.vel.z*.045);
  }
  cloud.put(Kind.Spark,x,y,z,Math.max(4,m*7),.13*a,.32,seed);
  cloud.put(Kind.Spark,x,y,z,Math.max(.72,m*2.5),a,1.4+.31*Math.sin(age*42+seed),seed);
}

export function gunSparks(stage: Stage, cloud: Cloud, pos: Point, age: number, fade: number, seed: number, hits: number): void {
  const m = pixel(stage,pos);
  for (let i=0; i<Math.min(14,5+hits); i++) {
    const a = i*2.399+seed*7, r = 2+random(seed,i)*4+age*21;
    const x = Math.cos(a), y = Math.sin(a), z = Math.cos(i*3.7);
    cloud.put(Kind.Spark,pos.x+x*r,pos.y+y*r*.6,pos.z+z*r,Math.max(m*2.6,.28),fade,1.18,seed,x,y,z);
  }
}
