import { HIT_POINT, MISS_POINT, RELEASE_POINT, WRONG_POINT } from '../../render/attack/deliveryVisual';
import { blast, Engine, fire, listen } from '../../ui/sound/flight';
import { sound } from '../../ui/sound/mixer';
import type { PodView } from './display';
import type { DeliveryPhase } from './delivery';

/** Both Hornet passes are scripted. Use the session transition once, regardless of how many displays draw it. */
export class RangeSound {
  private phase: DeliveryPhase = 'idle';
  private engine = new Engine();
  private release = RELEASE_POINT.clone().multiplyScalar(1000);
  private hit = HIT_POINT.clone().multiplyScalar(1000);

  update(view: PodView | null, phase: DeliveryPhase = 'idle', wrongTruck = false) {
    listen(view?.rangeCamera);
    if (this.phase !== phase) {
      if (phase === 'flight') sound.play('release', { at: this.release });
      if (phase === 'hit') blast(this.hit);
      if (phase === 'miss') blast((wrongTruck ? WRONG_POINT : MISS_POINT).clone().multiplyScalar(1000));
      if (phase === 'idle' || phase === 'approach') sound.reset();
      this.phase = phase;
    }
    if (phase === 'hit' || phase === 'miss') this.engine.stop();
    else this.engine.update('fa18c', this.release, 0, false, true, .32);
    fire(phase === 'hit' ? this.hit : undefined);
  }
}
