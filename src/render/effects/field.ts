import { Data3DTexture, LinearFilter, RepeatWrapping, Vector3 } from 'three';
import { DAYLIGHT } from '../daylight';
import type { Stage } from '../stage';
import { createEffectUniforms } from '../shared';

/** A periodic field of billows, curls and fine wisps. Generated once, no image load on a seek. */
function turbulence() {
  const n = 64, data = new Uint8Array(n ** 3 * 4);
  let seed = 3171;
  function octave(size: number, channel: number, weight: number) {
    const values = Float32Array.from({ length: size ** 3 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed / 4294967296 - .5) * weight;
    });
    const smooth = (x: number) => x * x * (3 - 2 * x);
    const ix = Array.from({ length: n }, (_, i) => Math.floor(i * size / n));
    const f = ix.map((x, i) => smooth(i * size / n - x));
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) {
      const a = ix[z] * size ** 2, b = (ix[z] + 1) % size * size ** 2;
      const c = ix[y] * size, d = (ix[y] + 1) % size * size;
      const line = (i: number) => (values[a+c+i]*(1-f[y])+values[a+d+i]*f[y])*(1-f[z])
        + (values[b+c+i]*(1-f[y])+values[b+d+i]*f[y])*f[z];
      for (let x = 0, j = 4 * (z*n+y)*n+channel; x < n; x++, j+=4) {
        data[j] = Math.max(0, Math.min(255, data[j] + line(ix[x])*(1-f[x]) + line((ix[x]+1)%size)*f[x] + .5));
      }
    }
  }
  data.fill(128);
  octave(5, 0, 196); octave(10, 0, 102); octave(20, 0, 54); octave(40, 0, 25);
  octave(8, 1, 222); octave(29, 2, 225);
  const t = new Data3DTexture(data, n, n, n);
  t.magFilter = t.minFilter = LinearFilter;
  t.wrapR = t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

let field: Data3DTexture | undefined;
let refs = 0;
/** One volume across the views of a page. Release the last GPU handle on unmount. */
export function acquireField(stage?: Pick<Stage, 'fx' | 'env'>) {
  refs++;
  const uniforms = {
    ...(stage?.fx ?? createEffectUniforms()),
    sun: { value: stage?.env?.sunDirection ?? new Vector3(.51, .61, .60).normalize() },
    eddy: { value: field ??= turbulence() },
  };
  let released = false;
  return { uniforms, dispose() {
    if (released) return;
    released = true;
    if (--refs === 0) { field?.dispose(); field = undefined; }
  } };
}

/** View depth in km. The TV and main view supply different textures and sizes on each draw. */
export const FIELD = DAYLIGHT + /* glsl */ `
uniform highp sampler3D eddy;
uniform sampler2D uDepth;
uniform vec2 uFxSize;
uniform float uFar, uHasDepth;
uniform vec3 sun, uGroundRgb;
float sat(float x) { return clamp(x, 0., 1.); }
float sq(float x) { return x*x; }
float hash(vec2 p) { vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 noise3d(vec3 p) { return texture(eddy,p).rgb; }
float sceneDepth() {
  if (uHasDepth < .5) return 1e5;
  return exp2(texture(uDepth, gl_FragCoord.xy/uFxSize).x*log2(uFar+1.))-1.;
}
`;
