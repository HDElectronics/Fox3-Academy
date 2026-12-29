import { BackSide, BoxGeometry, MathUtils, Mesh, ShaderMaterial, Vector3 } from 'three';
import { UNIT_PER_M } from '../units';
import { BOX_VERTEX, VOLUME } from './volume';
import { Cloud, Kind } from './cloud';
import type { acquireField } from './field';

export type Point = { x: number; y: number; z: number };
export type BurstKind = 'air' | 'miss' | 'bomb' | 'rocket' | 'gun' | 'fire' | 'water' | 'launch';
export interface Burst extends Point { kind: BurstKind; t0: number; seed: number; scale: number }
/** Art sizes, fade times and minimum radius in the tactical overview. */
const profiles = {
  air: [1, 9, 14], miss: [.34, 4, 6], bomb: [1, 10, 10], rocket: [.29, 5, 4], gun: [.08, 1.45, 1.5],
  fire: [.64, Infinity, 4], water: [1, 5, 9], launch: [.33, 4, 4],
} as const;
export function burst(kind: BurstKind, pos: Point, t0: number, scale = 1): Burst {
  const { x, y, z } = pos;
  const n = Math.sin(Math.round(x)*.37 + Math.round(y)*.83 + Math.round(z)*.63 + Math.round(t0*60)*.97)*4913.13;
  return { x, y, z, kind, t0, seed: n - Math.floor(n), scale };
}
export function alive(b: Burst, t: number): boolean { return t >= b.t0 && t-b.t0 < profiles[b.kind][1]; }
export function radiusM(b: Burst): number { return profiles[b.kind][0]*b.scale*20; }
export function fadeAt(b: Burst, age: number): number {
  const life = profiles[b.kind][1];
  return Number.isFinite(life) ? MathUtils.clamp((life-age)/(life*.48),0,1) : 1;
}
const clamp = MathUtils.clamp;
const smooth = MathUtils.smoothstep;
export function random(seed: number, i: number): number {
  const n = Math.sin(127.1*seed + 17.43*i)*43758.5453;
  return n - Math.floor(n);
}

/** Pool slots have no history. Each can draw any event at any age. */
export function volumeSlot(field: ReturnType<typeof acquireField>) {
  const u = { ...field.uniforms, hit: { value: 0 }, clock: { value: 0 }, fade: { value: 1 }, unit: { value: 1 },
    air: { value: false }, steps: { value: 64 }, column: { value: 0 }, cap: { value: 1 },
    lo: { value: new Vector3() }, hi: { value: new Vector3() }, offset: { value: new Vector3() } };
  const mesh = new Mesh(new BoxGeometry(), new ShaderMaterial({
    uniforms: u, vertexShader: BOX_VERTEX, fragmentShader: VOLUME, side: BackSide, depthWrite: false,
    depthTest: false, transparent: true, premultipliedAlpha: true,
  }));
  mesh.frustumCulled = false;
  return { mesh, draw(b: Burst, age: number, opacity: number, steps: number) {
    const air = b.kind === 'air' || b.kind === 'miss', fire = b.kind === 'fire';
    const h = fire ? Math.min(9, age + 1.6) : age;
    const r = 9 + 26*(1-Math.exp(-4.8*h)) + 2*h;
    const skirt = air || fire ? 0 : h < 6 ? 6 + 61*(1-Math.exp(-1.39*h)) : 0;
    const rays = h < 3.2 && !fire ? 6 + 83*h/(1+1.47*h) : 0;
    const w = Math.max(r, skirt, rays);
    u.lo.value.set(Math.min(-w,2.8*h-r), air ? -Math.max(r,rays) : -1, -w-1.75*h-(air ? 12 : 0));
    u.hi.value.set(Math.max(w,2.8*h+r), Math.max(rays,2+h*(8.7-.162*h)+r), w);
    u.air.value = air; u.hit.value = h; u.clock.value = age;
    u.column.value = fire ? smooth(age,.1,.95) : 0;
    u.cap.value = fire ? .46*smooth(age, 5, 8) : 1;
    u.fade.value = opacity*fadeAt(b, age); u.steps.value = steps;
    u.offset.value.set(b.seed, b.seed*.7, b.seed*1.83);
    mesh.visible = true;
    mesh.position.copy(b).multiplyScalar(UNIT_PER_M);
    mesh.scale.setScalar(u.unit.value = radiusM(b)*UNIT_PER_M/20);
  }, dispose() { mesh.removeFromParent(); mesh.material.dispose(); mesh.geometry.dispose(); } };
}

/** Compact billows for small bursts, with the same rise and cooling as the volume. */
export function billows(c: Cloud, b: Burst, age: number, opacity: number, metresPerPx: number, low: boolean): void {
  const { kind, seed, x, y, z } = b;
  const scale = Math.max(radiusM(b), profiles[kind][2]*metresPerPx)/20;
  const a = opacity*fadeAt(b,age);
  const r = (4+15*(1-Math.exp(-age*4.8))+age)*scale;
  if (kind === 'fire') {
    const n = low ? 12 : 21;
    for (let i = n-1; i >= 0; i--) {
      const f = (i/n+age*.117)%1, h = 78*f;
      const k = Math.min(1, (age*10-h+3)/4, (1-f)*5);
      c.put(Kind.Soot, x+(.28*h+Math.sin(8*f+seed*5))*scale, y+(h+2)*scale, z-.18*h*scale,
        (4+h*.29)*scale, a*k*.84, Math.max(0,1.31-h*.14), seed+f*2.6);
    }
    c.put(Kind.Soot,x,y+3*scale,z,4*scale,a*.84,.96+.21*Math.sin(age*9),seed+age*.2);
    return;
  }
  const ground = kind !== 'air' && kind !== 'miss';
  const dust = kind === 'gun' || kind === 'launch';
  const water = kind === 'water';
  if (ground) for (let i=0; i< (low ? 6 : 12); i++) {
    const th = i*2.4+seed, d = scale*(21+21*random(seed,i))*(1-Math.exp(-age*2));
    const h = water ? d*(.32+random(seed,20+i)*.72)*(1-smooth(age,.34,2.6)) : 0;
    c.put(water ? Kind.Spray : Kind.Dust,x+d*Math.cos(th),y+r*.14+h,z+d*Math.sin(th),r*.53,
      a*.6*Math.exp(-age*.54),0,seed+i+age*.1,0,h*.96,0);
    if (water) c.put(Kind.Spray,x+d*Math.cos(th),y+r*.09,z+d*Math.sin(th),r*.54,a*.7,0,seed+i+age*.17);
  }
  const heat = water ? 0 : dust ? Math.max(0,1-age*4) : Math.max(0,1.56-age*1.35);
  if (!water && !dust && age<2 && metresPerPx<scale*.72) {
    // Tapered streaks for the lower-cost representation, one instance each.
    for (let i=0; i<8; i++) {
      const th = i*2.4+seed*6, d = (34+random(seed,i)*15)*scale*age/(1+age);
      const dx = Math.sin(th)*d, dy = (ground ? .25+.6*random(seed,i) : Math.sin(th*7)*.65)*d, dz = Math.cos(th)*d;
      c.put(Kind.Soot,x+dx,y+dy,z+dz,scale*2.3,a*.87*(1-age*.5),heat,seed+i,dx*.63,dy*.63,dz*.63);
    }
  }
  const n = low ? 6 : 12;
  for (let i=0; i<n; i++) {
    const th = seed*6+i*2.4, d = r*(.25+.49*random(seed,4+i));
    const height = water ? (1-smooth(age,.3,3))*age*11 : age*(8.7-.162*age);
    c.put(water ? Kind.Spray : dust ? Kind.Dust : Kind.Soot, x+Math.cos(th)*d+scale*age*2.8,
      y+scale*(height+2)+r*(random(seed,28+i)-(ground ? .2 : .5)),z+Math.sin(th)*d-scale*age*1.75,
      r*(.6+.5*random(seed,i)),a*.8,heat*(.29+.98*random(seed,47+i)),seed+i+.085*age);
  }
}

export function shards(c: Cloud, b: Burst, age: number, px: number): void {
  if (age > 3 || b.kind === 'fire' || b.kind === 'water' || b.kind === 'launch') return;
  const n = clamp(Math.floor(px*1.7), 4, 210), s = radiusM(b)/20;
  for (let i=0; i<n; i++) {
    const a = random(b.seed,i)*6.283, v = random(b.seed,i+307), k = random(b.seed,i+21);
    const t = Math.max(0,age-.135*k), d = (23+99*v*v)*t/(1+t);
    const air = b.kind === 'air' || b.kind === 'miss';
    const x = Math.sin(a), z = Math.cos(a), y = random(b.seed,i+109)*1.5-(air ? .73 : 0);
    const h = 1.65 + y*d - 5.8*t*t, heat = Math.max(0,(1-k)*1.64-.72*t);
    if (!air && h<0) continue;
    const len = s*(.12+v*Math.exp(-t*2.45));
    c.put(heat > 0 ? Kind.Spark : Kind.Metal,b.x+x*d*s,b.y+h*s,b.z+z*d*s,s*(.11+.26*k),
      1-smooth(age,1.5,3),heat*heat,b.seed,x*len,y*len,z*len);
  }
}
