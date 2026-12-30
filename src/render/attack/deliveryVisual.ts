/** Scripted visual choreography only; no bomb ballistics or guidance model. Scene units are kilometres. */
import { BufferGeometry, CylinderGeometry, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, Vector3 } from 'three';
import { acquireField } from '../effects/field';
import { Cloud } from '../effects/cloud';
import { billows, burst, shards } from '../effects/burst';
import { graphicsLevel } from '../graphics';
import type { Effects } from '../effects';
import { asSymbology } from '../shared';
import { AssetVisual } from '../assets';
import type { Theme } from '../../ui/theme';
export interface DeliveryVisualState {
  phase: string; timer: number; bombCode?: string; laserOn?: boolean; laserCode?: string;
  releasedTarget?: 'assigned' | 'wrong' | null;
}
interface PodState { target: string | null; obscured: boolean }
export const WRONG_POINT = new Vector3(-.14, .002, .03);
export const RELEASE_POINT = new Vector3(-.13, .16, .16);
export const HIT_POINT = new Vector3(.14, .002, -.07);
export const MISS_POINT = new Vector3(.20, .002, -.025);
export function bombPosition(fraction: number, endpoint: Vector3): Vector3 {
  const t = Math.max(0, Math.min(1, fraction));
  return RELEASE_POINT.clone().lerp(endpoint, t).add(new Vector3(0, Math.sin(t * Math.PI) * .025, 0));
}
export class DeliveryVisual extends Group {
  readonly bomb = new Group();
  readonly impact = new Group();
  readonly positionCue = new Vector3();
  label = '';
  private readonly asset: AssetVisual;
  private readonly fallback: Mesh;
  private readonly trailGeometry = new BufferGeometry();
  private readonly trailMaterial: LineBasicMaterial;
  private readonly trail: Line;
  private field?: ReturnType<typeof acquireField>;
  private readonly low = graphicsLevel() === 'low';
  private smoke?: Cloud;
  private readonly blast = burst('bomb',{x:0,y:-2,z:0},0,.83);
  private readonly fire = burst('fire',{x:0,y:-2,z:0},0,.73);
  private readonly ring: Mesh;
  private readonly geometry = [new CylinderGeometry(.0011,.0011,.012,10), new RingGeometry(.8,1,40)];
  private readonly bodyMaterial: MeshStandardMaterial;
  private readonly ringMaterial: MeshBasicMaterial;
  private phase = 'idle';
  private code = '1688';
  private age = 0;
  private session: DeliveryVisualState | null = null;
  private disposed = false;
  constructor(theme: Theme, private readonly weapon: 'gbu12' | 'gbu38' = 'gbu12', private readonly flightSeconds = 12) {
    super();
    this.bodyMaterial = new MeshStandardMaterial({ color: theme.earth });
    this.fallback = new Mesh(this.geometry[0], this.bodyMaterial); this.fallback.rotation.x = Math.PI / 2;
    this.asset = new AssetVisual(weapon, { onReady: () => { this.fallback.visible = false; } });
    // Four-times exterior scale keeps the prop visible in the overview; it is a labelled teaching aid.
    this.asset.scale.setScalar(.004); this.bomb.add(this.fallback, this.asset);
    this.trailMaterial = new LineBasicMaterial({ color: theme.caution, transparent: true, opacity: .85, depthTest: false, toneMapped: false });
    this.trail = asSymbology(new Line(this.trailGeometry, this.trailMaterial)); this.trail.frustumCulled = false;
    this.ringMaterial = new MeshBasicMaterial({ color: theme.caution, transparent: true, opacity: .7, depthWrite: false, toneMapped: false });
    this.ring = asSymbology(new Mesh(this.geometry[1], this.ringMaterial)); this.ring.rotation.x = -Math.PI/2; this.impact.add(this.ring);
    this.add(this.bomb, this.trail, this.impact); this.bomb.visible = this.trail.visible = this.impact.visible = false;
  }
  update(delivery: DeliveryVisualState | null, pod: PodState, dt: number, range?: Pick<Effects, 'show'>): void {
    const phase = delivery?.phase ?? 'idle';
    if (this.session !== delivery || phase === 'idle' || phase === 'approach') {
      this.age = 0; this.bomb.visible = this.trail.visible = this.impact.visible = false; this.label = '';
    }
    if (delivery && phase === 'flight') {
      if (this.phase !== 'flight' || this.session !== delivery) this.code = delivery.bombCode ?? '';
      const p = 1 - delivery.timer / this.flightSeconds;
      const matching = this.weapon === 'gbu38' ? delivery.releasedTarget === 'assigned' : delivery.laserOn && delivery.laserCode === this.code && pod.target === 'assigned' && !pod.obscured;
      const endpoint = this.weapon === 'gbu38' ? (matching ? HIT_POINT : WRONG_POINT) : p < .5 || matching ? HIT_POINT : MISS_POINT;
      this.bomb.position.copy(bombPosition(p, endpoint));
      const direction = bombPosition(Math.min(1,p+.01), endpoint).sub(this.bomb.position).normalize();
      this.bomb.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0,0,-1), direction));
      this.bomb.visible = this.trail.visible = true; this.impact.visible = false;
      this.trailGeometry.setFromPoints(Array.from({length:32},(_,i)=>bombPosition(p*i/31,endpoint)));
      this.positionCue.copy(this.bomb.position); this.label = `${this.weapon === 'gbu38' ? 'GBU-38' : 'GBU-12'} · ${Math.ceil(delivery.timer)} s`;
    } else if (phase === 'hit' || phase === 'miss') {
      if (this.phase !== phase || this.session !== delivery) this.age = 0;
      // The delivery timer ends at impact. Continue on the view's supplied
      // delta, ignoring its dt=1 camera snap/resize sentinel.
      if (dt > 0 && dt < 1) this.age += dt;
      this.bomb.visible = false; this.impact.visible = true;
      this.impact.position.copy(phase === 'hit' ? HIT_POINT : this.weapon === 'gbu38' ? WRONG_POINT : MISS_POINT);
      this.positionCue.copy(this.impact.position); this.label = phase === 'hit' ? 'IMPACT · HIT' : 'IMPACT · MISS';
      const a = this.age;
      if (range) {
        if (this.smoke) this.smoke.visible = false;
        const { x, z } = this.impact.position;
        const ground = { x: x * 1000, y: 0, z: z * 1000 };
        range.show(burst('bomb',ground,0,this.blast.scale),a);
        if (phase === 'hit') range.show(burst('fire',ground,0,this.fire.scale),a);
      } else {
        // The sensor retains its compact, direct billows in the filtered scene.
        if (!this.smoke) {
          this.field = acquireField();
          this.smoke = new Cloud(this.field,this.low,320,true);
          this.smoke.scale.setScalar(.001);
          this.impact.add(this.smoke);
        }
        this.smoke.begin();
        if (a < 10) billows(this.smoke,this.blast,a,1,0,this.low);
        if (!this.low) shards(this.smoke,this.blast,a,83);
        if (phase === 'hit') billows(this.smoke,this.fire,a,1,0,this.low);
        this.smoke.end();
      }
      this.ring.position.y=.0005; this.ring.scale.setScalar(.006+Math.min(a,1.5)*.022); this.ringMaterial.opacity = Math.max(.15,.8-a*.3);
    }
    this.phase = phase; this.session = delivery;
  }
  override dispose(): void {
    if(this.disposed) return; this.disposed=true; this.asset.dispose();
    this.geometry.forEach(g=>g.dispose()); this.trailGeometry.dispose();
    for(const m of [this.bodyMaterial,this.trailMaterial,this.ringMaterial]) m.dispose();
    this.smoke?.dispose(); this.field?.dispose();
    this.clear();
  }
}
