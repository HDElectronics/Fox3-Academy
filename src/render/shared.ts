/**
 * Uniforms shared by every custom shader of one Stage (viewport, DPR, pixel scale, clock) and the
 * GLSL snippets that make custom shaders work with the Stage's logarithmic depth buffer.
 */
import { Color, Vector2, type Object3D, type Texture } from 'three';

export interface SharedUniforms {
  /** Skin's screen colour for a narrow edge around bright cues. */
  uOutline: { value: Color };
  /** Viewport size in CSS pixels. */
  uViewport: { value: Vector2 };
  /** Device pixel ratio actually used by the renderer. */
  uDpr: { value: number };
  /** Render units per CSS pixel at a view depth of 1 unit: 2·tan(fov/2) / viewportHeight. */
  uPxScale: { value: number };
  /** Real seconds since the Stage started (for purely cosmetic animation). */
  uClock: { value: number };
}

/** What smoke and fire need besides: how far away everything else in this picture is, and the light of the place. */
export interface EffectUniforms {
  /** Depth of the world as drawn (logarithmic, 0..1); null while there is none: then nothing is cut or softened. */
  uDepth: { value: Texture | null }; uHasDepth: { value: number };
  uFar: { value: number };
  /** Size of the smoke picture, pixels. */
  uFxSize: { value: Vector2 };
  uSunRgb: { value: Color }; uSkyRgb: { value: Color }; uGroundRgb: { value: Color };
}
export function createEffectUniforms(): EffectUniforms {
  return { uDepth: { value: null }, uHasDepth: { value: 0 }, uFar: { value: 2000 }, uFxSize: { value: new Vector2(1, 1) }, uSunRgb: { value: new Color(.95, .92, .85) }, uSkyRgb: { value: new Color(.30, .43, .66) }, uGroundRgb: { value: new Color(.16, .19, .09) } };
}

/**
 * Drawing layers (three.js layers). The world is drawn with real light levels and then turned into screen colours;
 * symbology (lines, rings, brackets, volumes, cones) is drawn afterwards in its exact token colours, against the world's depth.
 */
export const LAYER = { world: 0, symbology: 1 } as const;
/** Put an object and everything now under it on the symbology layer. */
export function asSymbology<T extends Object3D>(o: T): T { o.traverse(c => c.layers.set(LAYER.symbology)); return o; }

export function createSharedUniforms(screen = new Color(0)): SharedUniforms {
  return {
    uOutline: { value: screen },
    uViewport: { value: new Vector2(1, 1) },
    uDpr: { value: 1 },
    uPxScale: { value: 0.001 },
    uClock: { value: 0 },
  };
}

/** Vertex prelude: three's common helpers + log depth varyings. */
export const VERT_PRELUDE = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
`;
/** Put at the very end of main() in a vertex shader (after gl_Position is set). */
export const VERT_END = /* glsl */ `
#include <logdepthbuf_vertex>
`;
export const FRAG_PRELUDE = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
`;
/** Put at the end of main() in a fragment shader (after gl_FragColor is set, colours in linear space). */
export const FRAG_END = /* glsl */ `
#include <logdepthbuf_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

/** Render-order bands so transparent layers stack predictably. */
export const ORDER = {
  /** Last of the solid world, before anything clear. */
  sky: 1000,
  ground: -900,
  clouds: -10,
  shadows: 1,
  volume: 2,
  trails: 3,
  cones: 4,
  lines: 5,
  points: 6,
  overlay: 8,
} as const;
