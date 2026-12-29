import { RibbonGeometry, smokeMaterial, Trail } from '../ribbon';
import type { Stage } from '../stage';
import { UNIT_PER_M } from '../units';
import type { Point } from './burst';

/** Live paths outside TacticalScene. No new samples on paused frames. */
export class FlightSmoke {
  readonly trail: Trail;
  constructor(stage: Stage, density: number, readonly life: number) {
    this.trail = new Trail(new RibbonGeometry(128,.07), [smokeMaterial(stage,density,life)]);
    this.trail.visible = false;
    stage.effects.add(this.trail.meshes[0]);
  }
  sample(pos: Point, t: number): void {
    const path = this.trail.ribbon;
    if (Math.fround(t) === path.lastTime) return;
    path.track(pos.x*UNIT_PER_M,pos.y*UNIT_PER_M,pos.z*UNIT_PER_M,t,1);
    path.trimBefore(t-this.life);
    path.flush();
  }
  draw(t: number, on: boolean): boolean {
    const path = this.trail.ribbon;
    const active = t < path.lastTime+this.life;
    this.trail.visible = on && active && path.count > 1;
    this.trail.setTime(t);
    return active;
  }
  dispose(): void { this.trail.dispose(); }
}
