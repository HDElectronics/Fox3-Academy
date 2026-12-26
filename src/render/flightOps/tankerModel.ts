/**
 * The tanker exterior files (scripts/assets/source/aircraft/tankers/) and the nodes they carry: where a hose leaves its
 * pod, the boom with its sliding inner tube, the propellers and the MPRS pods. The sim owns the geometry: a file is
 * moved until its hose exit or boom pivot sits on the sim's point (src/data/tankers.ts), never the other way round.
 * Shows position only; no hose or boom mechanics (AGENTS.md rule 1).
 */
import { Quaternion, Vector3, type Object3D } from 'three';
import type { TankerData, TankerFrameVec, TankerId } from '../../sim/flightOps/types';
import type { SceneAssetId } from '../assetRegistry';

/** The KC-135 and the MPRS share one file; the MPRS shows its wing pods. */
export const TANKER_FILE: Record<TankerId, Extract<SceneAssetId, 'il78m' | 'kc135' | 'kc130'>> = {
  il78m: 'il78m', kc135: 'kc135', kc135mprs: 'kc135', kc130: 'kc130',
};
/** Propeller turn per metre flown (radians) and per update at most: a readable blur, not an engine speed. */
export const PROP_RAD_PER_M = 0.13, PROP_RAD_MAX = 0.3;

type Drive = 'hose' | 'boom' | 'boom.inner' | 'pods' | 'propeller';
interface Hinge { fox3_drive?: Drive; fox3_axis?: number[]; fox3_travel?: number }

export interface TankerModel {
  /** Where the file's origin goes in the tanker frame (level airframe). */
  readonly offset: Vector3;
  /** Point the boom nozzle at a point of the banked airframe (x right, y up, z aft; metres). No-op without a boom. */
  aimBoom(tip: Vector3): void;
  turnPropellers(metres: number): void;
}

const dir = new Vector3(), turn = new Quaternion();

/**
 * Bind a loaded file to a tanker, or null when it lacks the node this tanker needs (the caller keeps its stand-in).
 * The offset puts the hose exit on the sim's pod (left or right by its sign) or the boom hinge on the sim's pivot.
 */
export function bindTankerModel(content: Object3D, tanker: TankerData): TankerModel | null {
  const nodes: { node: Object3D; drive: Drive; axis: Vector3; travel: number }[] = [];
  content.updateMatrixWorld(true);
  content.traverse(node => {
    const { fox3_drive: drive, fox3_axis: axis, fox3_travel: travel } = node.userData as Hinge;
    if (drive && axis?.length === 3 && Number.isFinite(travel)) nodes.push({ node, drive, axis: new Vector3(...axis as [number, number, number]).normalize(), travel: travel! });
  });
  const of = (drive: Drive) => nodes.filter(n => n.drive === drive);
  const at = (node: Object3D) => content.worldToLocal(node.getWorldPosition(new Vector3()));
  const boom = of('boom')[0], inner = of('boom.inner')[0];
  const point: TankerFrameVec | undefined = tanker.boom?.pivot ?? tanker.drogue?.pod;
  const mark = tanker.boom ? boom?.node : of('hose').map(n => n.node).find(n => at(n).x * (point?.right ?? 0) > 0);
  if (!point || !mark || (tanker.boom && !inner)) return null;
  const offset = new Vector3(point.right, point.up, point.aft).sub(at(mark));
  for (const p of of('pods')) p.node.visible = !!tanker.drogue;
  const props = of('propeller');
  // A turning disc is almost clear: it must not lay a solid round shadow on the wing and the body.
  for (const p of props) p.node.traverse(n => { n.castShadow = false; });
  const rest = boom ? { hinge: at(boom.node), turned: boom.node.quaternion.clone(), slide: inner?.node.position.clone() } : null;
  return {
    offset,
    aimBoom(tip) {
      if (!tanker.boom || !boom || !inner || !rest?.slide) return;
      dir.copy(tip).sub(offset).sub(rest.hinge);
      const length = dir.length();
      if (length < 1e-3) return;
      boom.node.quaternion.copy(turn.setFromUnitVectors(boom.axis, dir.divideScalar(length))).multiply(rest.turned);
      // The travel of the hinge is the nozzle's distance as authored; the inner tube slides by the difference.
      inner.node.position.copy(rest.slide).addScaledVector(boom.axis, length - boom.travel);
    },
    turnPropellers(metres) {
      const step = Math.min(PROP_RAD_MAX, Math.abs(metres) * PROP_RAD_PER_M);
      if (step > 0) for (const p of props) p.node.rotateOnAxis(p.axis, step);
    },
  };
}
