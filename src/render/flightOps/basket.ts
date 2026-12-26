/**
 * The refuelling basket as the receiver pilot sees it: a coupling at the hose end, open ribs spreading aft and a fabric
 * ring round their ends. Local metres: the hose end at z = 0, the mouth aft (+z). Drawing values.
 */
import { BoxGeometry, CylinderGeometry, Matrix4, Quaternion, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BASKET = { mouthR: 0.4, lengthM: 0.72, ribs: 16 } as const;

/** Dark metal (coupling and ribs) and the light ring. The caller owns and disposes both. */
export function basketGeometry(): { frame: BufferGeometry; ring: BufferGeometry } {
  const { mouthR: r, lengthM: l, ribs } = BASKET;
  const parts: BufferGeometry[] = [
    new CylinderGeometry(0.11, 0.075, 0.34, 12).rotateX(Math.PI / 2).translate(0, 0, -0.05),
    new CylinderGeometry(0.085, 0.11, 0.1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.17),
  ];
  const z = new Vector3(0, 0, 1), q = new Quaternion(), m = new Matrix4(), one = new Vector3(1, 1, 1);
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const from = new Vector3(c * 0.1, s * 0.1, 0.02), to = new Vector3(c * r * 0.97, s * r * 0.97, l * 0.93), along = to.clone().sub(from);
    parts.push(new BoxGeometry(0.018, 0.018, along.length()).applyMatrix4(m.compose(from.lerp(to, 0.5), q.setFromUnitVectors(z, along.normalize()), one)));
  }
  // Fabric ring: a short open cone with a round lip, seen from both sides.
  const cloth: BufferGeometry[] = [
    new CylinderGeometry(r, r * 0.78, l * 0.3, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, l * 0.85),
    new TorusGeometry(r, 0.028, 6, 24).translate(0, 0, l),
  ];
  const frame = mergeGeometries(parts, false)!, ring = mergeGeometries(cloth, false)!;
  for (const g of [...parts, ...cloth]) g.dispose();
  return { frame, ring };
}
