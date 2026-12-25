#!/usr/bin/env node
/**
 * Draws the jet tiles' top-view silhouettes from the shipped models: reads src/assets/models/<id>.glb, projects every
 * triangle on the ground plane, traces the outline and writes src/pages/hangar/silhouettes.ts.
 * Run it again after a model changes shape:  node scripts/jet-silhouettes.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(ROOT, 'src/data/types.ts'), 'utf8');
const ids = ['FighterId', 'AttackId'].flatMap(n => [...src.match(new RegExp(`export type ${n}\\s*=([^;]+);`))[1].matchAll(/'([\w-]+)'/g)].map(m => m[1]));

const GRID = 400;           // cells along the longer side
const TOLERANCE = 0.9;      // cells: how far the simplified outline may stray

function readGlb(file) {
  const b = readFileSync(file), jsonLen = b.readUInt32LE(12);
  const gltf = JSON.parse(b.subarray(20, 20 + jsonLen)), bin = b.subarray(28 + jsonLen);
  const accessor = i => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type];
    // The rebuilt models store positions as normalized shorts (KHR_mesh_quantization); the node's scale undoes it.
    const [size, read, unit] = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] }[a.componentType];
    const div = a.normalized ? unit : 1;
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? size * n, out = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out.push(bin[read](at + k * stride + c * size) / div);
    return out;
  };
  return { gltf, accessor };
}

/** Column-major 4x4 of a node: its matrix, or translation, rotation and scale. */
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0));

/** Every triangle as [x, z] pairs, seen from above. */
function planform(file) {
  const { gltf, accessor } = readGlb(file), tris = [];
  const walk = (i, parent) => {
    const n = gltf.nodes[i], m = mul(parent, local(n));
    for (const p of n.mesh === undefined ? [] : gltf.meshes[n.mesh].primitives) {
      const pos = accessor(p.attributes.POSITION), idx = accessor(p.indices);
      const pt = k => [m[0] * pos[k * 3] + m[4] * pos[k * 3 + 1] + m[8] * pos[k * 3 + 2] + m[12], m[2] * pos[k * 3] + m[6] * pos[k * 3 + 1] + m[10] * pos[k * 3 + 2] + m[14]];
      for (let k = 0; k < idx.length; k += 3) tris.push([pt(idx[k]), pt(idx[k + 1]), pt(idx[k + 2])]);
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const i of gltf.scenes[gltf.scene ?? 0].nodes) walk(i, local({}));
  return tris;
}

function silhouette(file) {
  const tris = planform(file), all = tris.flat();
  const min = [0, 1].map(k => all.reduce((v, p) => Math.min(v, p[k]), Infinity)), max = [0, 1].map(k => all.reduce((v, p) => Math.max(v, p[k]), -Infinity));
  const cell = Math.max(max[0] - min[0], max[1] - min[1]) / GRID, W = Math.ceil((max[0] - min[0]) / cell) + 4, H = Math.ceil((max[1] - min[1]) / cell) + 4;
  const on = new Uint8Array(W * H), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] === 1;
  for (const t of tris) {
    const [a, b, c] = t.map(p => [(p[0] - min[0]) / cell + 2, (p[1] - min[1]) / cell + 2]);
    const cross = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), area = cross(a, b, c[0], c[1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
      const px = x + 0.5, py = y + 0.5, s = Math.sign(area);
      if (cross(a, b, px, py) * s >= -0.5 && cross(b, c, px, py) * s >= -0.5 && cross(c, a, px, py) * s >= -0.5) on[y * W + x] = 1;
    }
  }
  // Walk the cell edges round the shape, outside on the left, from its first cell; keep the longest loop.
  const seen = new Set(); let best = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!at(x, y) || at(x, y - 1) || seen.has(`${x},${y},0`)) continue;
    const loop = []; let cx = x, cy = y, d = 0;   // d: 0 right along the top edge, 1 down, 2 left, 3 up
    do {
      if (d === 0) seen.add(`${cx},${cy},0`);
      loop.push([cx + (d === 1 || d === 2 ? 1 : 0), cy + (d >= 2 ? 1 : 0)]);
      const [fx, fy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][d], [lx, ly] = [[1, -1], [1, 1], [-1, 1], [-1, -1]][d];
      if (at(cx + lx, cy + ly)) { cx += lx; cy += ly; d = (d + 3) % 4; } else if (at(cx + fx, cy + fy)) { cx += fx; cy += fy; } else d = (d + 1) % 4;
    } while (!(cx === x && cy === y && d === 0));
    if (loop.length > best.length) best = loop;
  }
  // Douglas-Peucker on the two halves, split at the farthest pair.
  const simplify = pts => {
    const [p, q] = [pts[0], pts.at(-1)], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let far = 0, k = 0;
    for (let i = 1; i < pts.length - 1; i++) { const dist = Math.abs((q[0] - p[0]) * (p[1] - pts[i][1]) - (p[0] - pts[i][0]) * (q[1] - p[1])) / len; if (dist > far) { far = dist; k = i; } }
    return far > TOLERANCE ? [...simplify(pts.slice(0, k + 1)).slice(0, -1), ...simplify(pts.slice(k))] : [p, q];
  };
  const half = best.length >> 1, line = [...simplify(best.slice(0, half + 1)).slice(0, -1), ...simplify([...best.slice(half), best[0]]).slice(0, -1)];
  const k = 100 / GRID, num = v => String(Math.round(v * k * 10) / 10);
  return { w: Math.round(W * k * 10) / 10, h: Math.round(H * k * 10) / 10, d: 'M' + line.map(p => `${num(p[0])} ${num(p[1])}`).join('L') + 'Z' };
}

const rows = ids.map(id => { const s = silhouette(join(ROOT, `src/assets/models/${id}.glb`)); console.log(id, s.w, s.h, s.d.length, 'characters'); return `  ${id}: { w: ${s.w}, h: ${s.h}, d: '${s.d}' },`; });
writeFileSync(join(ROOT, 'src/pages/hangar/silhouettes.ts'), `/** Top-view outlines of the shipped jet models, nose up. Written by scripts/jet-silhouettes.mjs; do not edit. */
import type { AircraftId } from '../../data/types';

export const SILHOUETTES: Record<AircraftId, { w: number; h: number; d: string }> = {
${rows.join('\n')}
};
`);
