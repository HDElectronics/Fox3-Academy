/**
 * Chase camera of the ground-attack pages: close behind the jet's left wing, looking past it toward the target, so the
 * jet reads as an aircraft and the laser line, the weapon and its smoke leave into the picture. It turns with the jet.
 */
import type { EntityId } from '../../sim/types';
import type { CameraRig } from '../cameras';

/** Drawing values: metres from the jet, degrees the view turns right of the jet's heading, degrees above it. */
export const ATTACK_CHASE = { distance: 60, bearingDeg: 24, elevationDeg: 8 } as const;

export function chaseAttackJet(rig: Pick<CameraRig, 'setMode'>, id: EntityId): void {
  rig.setMode('chase', { focus: id, lookAt: null, ...ATTACK_CHASE, instant: true });
}
