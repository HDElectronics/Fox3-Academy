/**
 * Hard sun shadows on one flat surface (the ground, the sea, the carrier's deck): the casting shapes are drawn a second time,
 * pressed flat onto the surface along the sun's rays. No shadow map, one dark material; the stencil keeps overlapping
 * shadows from adding up and cuts them at the surface's edge.
 */
import {
  AlwaysStencilFunc, DoubleSide, EqualStencilFunc, IncrementStencilOp, Matrix4, MeshBasicMaterial, ReplaceStencilOp, type Color, type Material,
} from 'three';

/** Stencil values of the surfaces that take shadows: the ground and sea, or the deck of a ship above them. */
export const SHADOW_SURFACE = { ground: 2, deck: 4 } as const;
export type ShadowSurface = keyof typeof SHADOW_SURFACE;

/** Mark a material as a surface these shadows may fall on. */
export function takesShadows<T extends Material>(m: T, on: ShadowSurface = 'ground'): T {
  m.stencilWrite = true; m.stencilRef = SHADOW_SURFACE[on]; m.stencilFunc = AlwaysStencilFunc; m.stencilZPass = ReplaceStencilOp;
  return m;
}

export function shadowMaterial(color: Color, on: ShadowSurface = 'ground', opacity = 0.42): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: DoubleSide,
    stencilWrite: true, stencilRef: SHADOW_SURFACE[on], stencilFunc: EqualStencilFunc, stencilZPass: IncrementStencilOp,
  });
}

/**
 * Matrix that presses points onto the plane y = `y` along the rays of a sun in direction `sun` (unit, toward the sun).
 * `lift` keeps the shadow clear of the surface and its paint.
 */
export function flattenAlongSun(sun: { x: number; y: number; z: number }, y: number, lift: number, out = new Matrix4()): Matrix4 {
  const up = Math.max(0.15, sun.y), kx = sun.x / up, kz = sun.z / up;
  return out.set(1, -kx, 0, kx * y, 0, 1e-5, 0, y + lift, 0, -kz, 1, kz * y, 0, 0, 0, 1);
}
