/**
 * Moving parts authored in an exterior file (scripts/assets/source/aircraft/jetkit.py): empties that carry a drive, a
 * hinge axis and a travel. Shows positions only; no linkage, timing or flight behaviour.
 */
import { Quaternion, Vector3, type Group, type Object3D } from 'three';
import type { JetConfig } from './jets';

export type RigDrive = keyof JetConfig;
export interface JetRig {
  /** Drives this file moves itself; JetMesh adds its own simple parts for the others. */
  readonly drives: ReadonlySet<RigDrive>;
  apply(config: Readonly<JetConfig>): void;
}
const DRIVES: readonly RigDrive[] = ['gear', 'flaps', 'speedbrake', 'hook'];

/** Bind every hinge in `content`, or null when the file has none. */
export function bindJetRig(content: Group | null): JetRig | null {
  const hinges: { node: Object3D; base: Quaternion; axis: Vector3; travel: number; drive: RigDrive; stays: boolean }[] = [];
  content?.traverse(node => {
    const { fox3_drive: drive, fox3_axis: axis, fox3_travel: travel, fox3_stays: stays } =
      node.userData as { fox3_drive?: RigDrive; fox3_axis?: number[]; fox3_travel?: number; fox3_stays?: number };
    if (!drive || !DRIVES.includes(drive) || axis?.length !== 3 || !Number.isFinite(travel)) return;
    hinges.push({ node, base: node.quaternion.clone(), axis: new Vector3(...axis as [number, number, number]).normalize(), travel: travel!, drive, stays: !!stays });
  });
  if (!hinges.length) return null;
  const turn = new Quaternion();
  return {
    drives: new Set(hinges.map(h => h.drive)),
    apply(config) {
      for (const h of hinges) {
        const k = config[h.drive];
        // Gear is authored down and hidden once it is up, except wheels that stay half out (A-10); the rest is authored closed.
        h.node.quaternion.copy(h.base).multiply(turn.setFromAxisAngle(h.axis, h.travel * (h.drive === 'gear' ? 1 - k : k)));
        if (h.drive === 'gear') h.node.visible = h.stays || k > 0.001;
      }
    },
  };
}
