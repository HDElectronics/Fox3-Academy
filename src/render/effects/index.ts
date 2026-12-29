import { Frustum, Group, MathUtils, Matrix4, Sphere, Vector3, type Object3D } from 'three';
import { graphicsLevel, onGraphicsLevel } from '../graphics';
import type { Stage } from '../stage';
import { UNIT_PER_M } from '../units';
import { SurfaceMarks } from './surface';
import { plumeSlot } from './plume';
import { acquireField } from './field';
import { alive, billows, radiusM, shards, volumeSlot, type Burst, type Point } from './burst';
import { wreckAt } from './wreck';
import { Cloud, Kind } from './cloud';

export { alive, burst, type Burst, type Point } from './burst';
export { Kind } from './cloud';

export { wreckAt, wreckContact } from './wreck';
const v = new Vector3();
const frustum = new Frustum(), cameraMatrix = new Matrix4(), bounds = new Sphere();
const limits = {
  high: { bursts: 48, flames: 40, volumes: 3, particles: 2048 },
  low: { bursts: 24, flames: 16, volumes: 0, particles: 512 },
};
type EffectHost = Pick<Stage, 'camera' | 'effects' | 'fx' | 'env' | 'pxPerUnit'> & Partial<Pick<Stage, 'onFrame' | 'track'>>;
const pools = new WeakMap<EffectHost, Effects>();

/** One shared draw budget even if several lesson layers submit events. Submit from the
 * view/late callbacks; commit once after the camera moves, before the pod view. */
export function effectsFor(stage: Stage): Effects {
  let pool = pools.get(stage);
  if (!pool) { pool = new Effects(stage); pools.set(stage,pool); }
  return pool;
}

export class Effects {
  groundHeight = (_x: number, _z: number): number => 0;
  private readonly root = new Group();
  private get low(): boolean { return graphicsLevel() === 'low'; }
  private get budget() { return limits[graphicsLevel()]; }
  private readonly field;
  private readonly slots: ReturnType<typeof volumeSlot>[] = [];
  private readonly plumes: ReturnType<typeof plumeSlot>[] = [];
  private lit = 0;
  private readonly pending: { b: Burst; age: number; px: number; mpp: number; inView: boolean }[] = [];
  readonly cloud: Cloud;
  private readonly marks: SurfaceMarks;
  private readonly off;
  private readonly offQuality;
  constructor(private stage: EffectHost) {
    this.field = acquireField(stage);
    this.cloud = new Cloud(this.field, this.low, limits.high.particles);
    this.cloud.limit = this.budget.particles;
    this.marks = new SurfaceMarks(this.field);
    this.root.add(this.cloud,this.marks);
    stage.effects.add(this.root);
    this.off = stage.onFrame?.(() => this.commit(), { priority: 350, always: true });
    // A flight in progress survives an Auto step down without a remount.
    this.offQuality = onGraphicsLevel(level => {
      this.cloud.setLow(level === 'low');
      this.cloud.limit = this.budget.particles;
      for (const slot of this.plumes) slot.dispose();
      this.plumes.length = this.lit = 0;
    });
    stage.track?.(this);
  }
  get uniforms() { return this.field.uniforms; }
  plume(model: Object3D, x: number, y: number, z: number, r: number, length: number, t: number, missile = false, power = 1): void {
    if (!model.visible || this.lit >= this.budget.flames) return;
    if (!this.plumes[this.lit]) {
      const slot = plumeSlot(this.field,this.low);
      this.plumes.push(slot); this.root.add(slot.mesh);
    }
    this.plumes[this.lit++].draw(model,x,y,z,r,length,t,missile,power);
  }
  exhaust(model: Object3D, length: number, t: number): void {
    this.plume(model,0,0,length*.49,length*.019,length*.45,t,true);
  }
  show(b: Burst, t: number): void {
    if (b.kind === 'water' || b.kind === 'bomb' || b.kind === 'rocket' || b.kind === 'gun') this.marks.put(b,t-b.t0);
    if (alive(b,t)) this.pending.push({ b, age: t-b.t0, px: 0, mpp: 0, inView: false });
  }
  wreck(pos: Point, vel: Point, age: number, scale: number, sinceContact = 0): void {
    // Stop emitting at contact and keep the smoke already in the air. Shorten
    // the history on a fast descent so the bounded batch stays a continuous plume.
    const span = Math.min(1.8, 20 / Math.max(age-sinceContact, 1));
    if (sinceContact >= span) return;
    const px = this.stage.pxPerUnit(wreckAt(v,pos,vel,age-sinceContact).multiplyScalar(UNIT_PER_M).distanceTo(this.stage.camera.position))*UNIT_PER_M;
    const n = Math.min(this.low ? 22 : 98,Math.ceil(12+px*24));
    const step = Math.min(span,age)/n;
    for (let i=n; i>=0; i--) {
      const dt = step*i;
      if (dt < sinceContact) continue;
      wreckAt(v,pos,vel,age-dt);
      const heat = Math.max(0,1.31-4.7*dt*Math.max(1,age/7))*(.84+.24*Math.sin(43*dt+age*6));
      const r = (3.25+dt*4.6+1.1*Math.sin(dt*26+age*9))*scale;
      const drift = dt*1.6;
      // Stretch each puff along the local tangent to bridge successive samples.
      const fall = age-dt, along = .945*step/(1+2.7*fall);
      this.cloud.put(Kind.Soot,v.x+drift*Math.sin(dt*21),v.y+dt*3+drift*Math.cos(dt*11),v.z,r,
        (1-i/n)*.77,heat,dt*3.5+age*.16,
        vel.x*along,vel.y*along-9.2*fall*step,vel.z*along);
    }
  }
  /** Standalone views call this after placing their camera; Stage does so automatically. */
  commit(): void {
    for (let i=this.lit; i<this.plumes.length; i++) this.plumes[i].mesh.visible = false;
    this.lit = 0;
    for (const slot of this.slots) slot.mesh.visible = false;
    const camera = this.stage.camera;
    if (this.pending.length) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for (const e of this.pending) {
      const dist = bounds.center.copy(e.b).multiplyScalar(UNIT_PER_M).distanceTo(camera.position);
      bounds.radius = radiusM(e.b)*UNIT_PER_M*4;
      e.inView = frustum.intersectsSphere(bounds);
      e.mpp = 1/(UNIT_PER_M*this.stage.pxPerUnit(Math.max(.001,dist)));
      e.px = radiusM(e.b)/e.mpp;
    }
    // Retain compact off-axis effects for the second camera, but never let
    // them take a volume slot from a burst visible in the main picture.
    this.pending.sort((a,b) => Number(b.inView)-Number(a.inView) || b.px-a.px || a.age-b.age);
    let used = 0;
    const count = Math.min(this.pending.length,this.budget.bursts);
    for (let i=0; i<count; i++) {
      const { b, age, px, mpp, inView } = this.pending[i];
      const detailed = inView && used < this.budget.volumes && b.kind !== 'gun' && b.kind !== 'water' && b.kind !== 'launch';
      const mix = detailed ? MathUtils.smoothstep(px, 24, 48) : 0;
      if (mix > 0) {
        if (!this.slots[used]) {
          const slot = volumeSlot(this.field);
          this.root.add(slot.mesh);
          this.slots.push(slot);
        }
        this.slots[used++].draw(b,age,mix,px>100 ? 84 : 48);
      }
      if (mix < 1) billows(this.cloud,b,age,1-mix,mpp,this.low);
    }
    // Spend leftover particles on individual flecks only after every burst has its silhouette.
    for (let i=0; i<count; i++) {
      const { b, age, px, inView } = this.pending[i];
      if (inView && px > 12) shards(this.cloud,b,age,this.low ? Math.min(px,26) : px);
    }
    this.marks.commit();
    this.cloud.end(); this.cloud.begin();
    this.pending.length = 0;
  }
  dispose(): void {
    this.offQuality(); this.off?.(); this.root.removeFromParent();
    for (const slot of this.slots) slot.dispose();
    for (const slot of this.plumes) slot.dispose();
    this.marks.dispose();
    this.cloud.dispose(); this.field.dispose(); pools.delete(this.stage);
  }
}
