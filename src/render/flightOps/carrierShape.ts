/**
 * The two carriers' shapes, ship-local metres (x starboard, y up from the sea, z aft; ramp at the origin): flared hull
 * with a boot stripe, deck-edge walkways, lifts, island, masts, deck paint and vehicles. Recognition level, drawn from
 * general knowledge of the two silhouettes; not ship plans. The landing area, wires, catapults, ski-jump and landing
 * aid are not here: they follow the sim and stay in carrier.ts and launchDeck.ts.
 */
import type { ShipId } from '../../sim/flightOps/types';
import { SHIPS, SHIP_HULL } from '../../data/ships';
import type { Spot } from './parkedJets';
import { Solid, type P3 } from './solid';

export type ShipPart = 'hull' | 'boot' | 'edge' | 'house' | 'dark' | 'glass' | 'white' | 'yellow' | 'red' | 'lift';

/** Port and starboard deck edge (c, metres) at `a` metres forward of the ramp, from the outline polygon. */
export function deckEdges(outline: readonly (readonly [number, number])[], a: number): [number, number] {
  const cs: number[] = [];
  for (let i = 0; i < outline.length; i++) {
    const [a0, c0] = outline[i]!, [a1, c1] = outline[(i + 1) % outline.length]!;
    if (a0 === a1) { if (Math.abs(a - a0) < 1e-6) cs.push(c0, c1); continue; }
    if (a >= Math.min(a0, a1) - 1e-6 && a <= Math.max(a0, a1) + 1e-6) cs.push(c0 + (c1 - c0) * (a - a0) / (a1 - a0));
  }
  return [Math.min(...cs), Math.max(...cs)];
}

/** Half-breadth of the hull at the waterline (drawing values): full amidships, fine at the bow, a little narrower aft. */
export function waterlineHalf(id: ShipId, a: number): number {
  const { lengthM: L } = SHIP_HULL[id], full = id === 'cvn' ? 20.5 : 18.5, bow = L * 0.975, run = L * 0.4;
  if (a >= bow) return 0;
  const fore = a > bow - run ? 1 - ((a - (bow - run)) / run) ** 2.1 : 1;
  return full * Math.max(0, fore) * (0.8 + 0.2 * Math.min(1, a / (L * 0.12)));
}

const at = (a: number, c: number, y: number): P3 => [c, y, -a];

function hull(s: Solid<ShipPart>, id: ShipId, outline: readonly (readonly [number, number])[], H: number): void {
  const L = SHIP_HULL[id].lengthM;
  // Stations: even spacing plus every corner of the deck outline, so the sides meet the deck exactly.
  const stations = [...new Set([...Array.from({ length: 27 }, (_, i) => (i / 26) * L), ...outline.map(p => p[0])].map(a => +a.toFixed(3)))].sort((x, y) => x - y);
  type Ring = P3[];
  const ring = (a: number, side: -1 | 1): Ring => {
    const e = deckEdges(outline, a), edge = side < 0 ? e[0] : e[1], w = waterlineHalf(id, Math.min(a, L * 0.97)) * side, rake = Math.max(0, a - L * 0.93);
    const wall = side * Math.max(Math.abs(w), Math.min(Math.abs(edge) * 0.72, Math.abs(w) + 2.2 + rake * 0.18));
    // Waterline, boot stripe, main hull, then the overhang out to the deck edge.
    return [at(Math.min(a, L * 0.97), w, -1.5), at(Math.min(a, L * 0.972), w, 1.5), at(Math.min(a, L * 0.985), wall, H * 0.56), at(a, edge * 0.94, H - 2.6), at(a, edge, H - 1.9), at(a, edge, H)];
  };
  const keys: ShipPart[] = ['boot', 'hull', 'hull', 'hull', 'edge'];
  for (const side of [-1, 1] as const) {
    let prev = ring(stations[0]!, side);
    for (const a of stations.slice(1)) {
      const next = ring(a, side);
      keys.forEach((k, i) => (side > 0 ? s.quad(k, prev[i]!, next[i]!, next[i + 1]!, prev[i + 1]!) : s.quad(k, next[i]!, prev[i]!, prev[i + 1]!, next[i + 1]!)));
      prev = next;
    }
  }
  // Transom and stem.
  for (const [a, flip] of [[0, false], [L, true]] as const) {
    const p = ring(a, -1), q = ring(a, 1);
    keys.forEach((k, i) => (flip ? s.quad(k, q[i]!, p[i]!, p[i + 1]!, q[i + 1]!) : s.quad(k, p[i]!, q[i]!, q[i + 1]!, p[i + 1]!)));
  }
  // Transom details: the round-down's shadow line and the fantail opening.
  s.quad('dark', at(-0.05, -11, H * 0.5), at(-0.05, 11, H * 0.5), at(-0.05, 11, H * 0.72), at(-0.05, -11, H * 0.72));
  // Walkway just below the deck edge along both sides, with its lip.
  for (const side of [-1, 1] as const) {
    let p: [number, number] | null = null;
    for (const a of stations.filter(v => v > 8 && v < L * 0.9)) {
      const e = deckEdges(outline, a), c = side < 0 ? e[0] : e[1];
      if (p) {
        const y = H - 1.5, o0 = p[1] + side * 1.9, o1 = c + side * 1.9;
        const [i0, i1, x0, x1] = [at(p[0], p[1], y), at(a, c, y), at(p[0], o0, y), at(a, o1, y)];
        if (side > 0) s.quad('dark', i0, x0, x1, i1); else s.quad('dark', x0, i0, i1, x1);
        const [u0, u1] = [at(p[0], o0, y + 0.9), at(a, o1, y + 0.9)], [d0, d1] = [at(p[0], o0, y - 0.7), at(a, o1, y - 0.7)];
        if (side > 0) { s.quad('edge', d0, d1, u1, u0); s.quad('dark', d1, d0, i0, i1); } else { s.quad('edge', d1, d0, u0, u1); s.quad('dark', d0, d1, i1, i0); }
      }
      p = [a, c];
    }
  }
}

/** Seven-segment style digit painted flat (deck) or on a wall. `put(x0, y0, x1, y1)` draws one bar in the digit's 1 x 1.8 box. */
const SEGMENTS: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const BARS: Record<string, [number, number, number, number]> = {
  a: [0, 1.8, 1, 1.8], b: [1, 0.9, 1, 1.8], c: [1, 0, 1, 0.9], d: [0, 0, 1, 0], e: [0, 0, 0, 0.9], f: [0, 0.9, 0, 1.8], g: [0, 0.9, 1, 0.9],
};
export function digits(text: string, put: (x0: number, y0: number, x1: number, y1: number) => void): void {
  [...text].forEach((ch, i) => { for (const seg of SEGMENTS[ch] ?? '') { const b = BARS[seg]!; put(b[0] + i * 1.6, b[1], b[2] + i * 1.6, b[3]); } });
}

/** Rows of square windows along one face of a house. */
function windows(s: Solid<ShipPart>, a0: number, a1: number, c: number, y: number, side: -1 | 1, h = 1.3, step = 2.1): void {
  for (let a = a0; a + step * 0.7 < a1; a += step) {
    const p = [at(a, c + side * 0.06, y), at(a + step * 0.72, c + side * 0.06, y), at(a + step * 0.72, c + side * 0.06, y + h), at(a, c + side * 0.06, y + h)] as const;
    if (side > 0) s.quad('glass', ...p); else s.quad('glass', p[1], p[0], p[3], p[2]);
  }
}
const frontWindows = (s: Solid<ShipPart>, a: number, c0: number, c1: number, y: number, dir: -1 | 1, h = 1.3, step = 1.9) => {
  for (let c = c0; c + step * 0.7 < c1; c += step) {
    const p = [at(a + dir * 0.06, c, y), at(a + dir * 0.06, c + step * 0.74, y), at(a + dir * 0.06, c + step * 0.74, y + h), at(a + dir * 0.06, c, y + h)] as const;
    if (dir < 0) s.quad('glass', ...p); else s.quad('glass', p[1], p[0], p[3], p[2]);
  }
};
/** House block from a0 to a1, c0 to c1, foot at y (metres). */
const house = (s: Solid<ShipPart>, a0: number, a1: number, c0: number, c1: number, y: number, h: number, k: ShipPart = 'house', top = 1) =>
  s.box(k, (c0 + c1) / 2, y, -(a0 + a1) / 2, c1 - c0, h, a1 - a0, { top });
/** Railed platform: a thin plate with a low rim. */
const deckPlate = (s: Solid<ShipPart>, a0: number, a1: number, c0: number, c1: number, y: number) => { house(s, a0, a1, c0, c1, y, 0.3, 'edge'); };

function cvnIsland(s: Solid<ShipPart>, L: number, H: number): void {
  const a = L * 0.4, c = 30.5; // a little aft of the middle of the ship, on the starboard edge
  house(s, a, a + 30, c - 4.2, c + 5.4, H, 7.5);
  house(s, a + 2, a + 27, c - 4.6, c + 5.4, H + 7.5, 3.4);
  deckPlate(s, a + 0.6, a + 28.6, c - 5.8, c + 6.2, H + 10.9);
  // Bridges: two window bands one above the other, forward; the tower for flight control hangs out to port.
  house(s, a + 8, a + 27.5, c - 4.8, c + 5, H + 11.2, 3.3); windows(s, a + 9, a + 27, c - 4.8, H + 12.6, -1); frontWindows(s, a + 27.5, c - 4.4, c + 4.8, H + 12.6, 1);
  deckPlate(s, a + 7, a + 28.6, c - 6, c + 6, H + 14.5);
  house(s, a + 10, a + 25.5, c - 4.4, c + 4.4, H + 14.8, 3.2); windows(s, a + 10.6, a + 25, c - 4.4, H + 16.1, -1); frontWindows(s, a + 25.5, c - 4, c + 4.2, H + 16.1, 1);
  house(s, a + 3, a + 10, c - 7.2, c - 1, H + 13.4, 3); windows(s, a + 3.4, a + 9.8, c - 7.2, H + 14.5, -1, 1.5, 1.6); frontWindows(s, a + 3, c - 7, c - 1, H + 14.5, -1, 1.5, 1.6);
  deckPlate(s, a + 9, a + 26.5, c - 5.4, c + 5.4, H + 18);
  // Main mast with yards and radars, the lattice drawn solid.
  s.tube('house', c, H + 18.3, -(a + 15), 1.5, 0.75, 19, 8);
  for (const [y, w] of [[25, 9], [30, 7], [34.5, 4.5]] as const) { s.box('edge', c, H + y, -(a + 15), w, 0.35, 0.35); s.box('edge', c, H + y, -(a + 15), 0.35, 0.35, w * 0.6); }
  s.tube('dark', c, H + 37.3, -(a + 15), 0.28, 0.1, 8, 5);
  s.box('house', c, H + 27.2, -(a + 17.4), 4.8, 3.2, 0.5, { yaw: 0.3 });
  s.box('dark', c, H + 28.5, -(a + 17.75), 4.2, 2.4, 0.15, { yaw: 0.3 });
  s.box('house', c + 0.5, H + 18.3, -(a + 23.5), 5.4, 3.8, 0.6, { yaw: -0.45 });
  for (const [da, dc, r] of [[5, 2.5, 1.5], [20, -3, 1.1], [12, 4, 1]] as const) { s.tube('white', c + dc, H + (da < 8 ? 11.2 : 18.3), -(a + da), r * 0.7, r, r * 0.9, 9); s.tube('white', c + dc, H + (da < 8 ? 11.2 : 18.3) + r * 0.9, -(a + da), r, 0, r * 0.8, 9); }
  // Second, separate mast behind the island.
  s.tube('house', c + 3, H, -(a - 9), 1.2, 0.6, 27, 8); s.box('edge', c + 3, H + 22, -(a - 9), 6, 0.35, 0.35); s.box('house', c + 3, H + 27, -(a - 9), 5.6, 1.7, 1, { yaw: 0.8 });
  // Lower doors and hoses as dark patches on the deck side.
  for (const d of [4, 11, 19]) house(s, a + d, a + d + 1.5, c - 4.28, c - 4.2, H + 0.1, 2.2, 'dark');
  // Ship number high on both sides.
  for (const side of [-1, 1] as const) digits('71', (x0, y0, x1, y1) => {
    const X = (v: number) => a + (side < 0 ? 16.5 - v * 2.1 : 11.5 + v * 2.1), cc = side < 0 ? c - 4.68 : c + 5.48, y = H + 3 + y0 * 1.9, y2 = H + 3 + y1 * 1.9, t = 0.32;
    const [a0, a1] = [Math.min(X(x0), X(x1)) - t, Math.max(X(x0), X(x1)) + t], lo = Math.min(y, y2) - t, hi = Math.max(y, y2) + t;
    const q = [at(a0, side < 0 ? c - 4.26 : cc, lo), at(a1, side < 0 ? c - 4.26 : cc, lo), at(a1, side < 0 ? c - 4.26 : cc, hi), at(a0, side < 0 ? c - 4.26 : cc, hi)] as const;
    if (side > 0) s.quad('white', ...q); else s.quad('white', q[1], q[0], q[3], q[2]);
  });
}

function kuzIsland(s: Solid<ShipPart>, L: number, H: number): void {
  const a = L * 0.45, c = 27.5; // the long island of the Soviet-built ship, funnel aft
  house(s, a, a + 54, c - 5.5, c + 7, H, 8.6);
  house(s, a + 5, a + 50, c - 5, c + 6.4, H + 8.6, 4);
  deckPlate(s, a + 3, a + 52, c - 6.4, c + 7.4, H + 12.4);
  house(s, a + 24, a + 49, c - 5.4, c + 5.8, H + 12.7, 3.6); windows(s, a + 25, a + 48.6, c - 5.4, H + 14.2, -1); frontWindows(s, a + 49, c - 5, c + 5.6, H + 14.2, 1);
  deckPlate(s, a + 23, a + 50.4, c - 6.8, c + 7, H + 16.3);
  // The tall square block with the big flat radar faces.
  house(s, a + 25, a + 42, c - 5, c + 5.4, H + 16.6, 9.5, 'house', 0.86);
  for (const side of [-1, 1] as const) {
    const cc = (side < 0 ? c - 4.85 : c + 5.25), q = [at(a + 29, cc + side * 0.1, H + 18), at(a + 38, cc + side * 0.1, H + 18), at(a + 37.6, cc - side * 0.35, H + 24.6), at(a + 29.4, cc - side * 0.35, H + 24.6)] as const;
    if (side > 0) s.quad('edge', ...q); else s.quad('edge', q[1], q[0], q[3], q[2]);
  }
  deckPlate(s, a + 26, a + 41, c - 4.6, c + 5, H + 26.1);
  s.tube('house', c, H + 26.4, -(a + 35), 3.6, 3.2, 5, 12); s.tube('white', c, H + 31.4, -(a + 35), 3.4, 1.6, 2.6, 12, 'white'); s.tube('house', c, H + 34, -(a + 35), 0.7, 0.35, 9, 6);
  for (const y of [36, 39.5]) s.box('edge', c, H + y, -(a + 35), 7, 0.35, 0.35);
  s.box('house', c, H + 26.4, -(a + 28), 6.4, 3, 0.7, { yaw: 0.5 });
  // Funnel: raked block, dark top.
  house(s, a + 8, a + 21, c - 3.6, c + 5, H + 12.7, 9, 'house', 0.82); house(s, a + 9.4, a + 19.6, c - 2.8, c + 4.2, H + 21.7, 1, 'dark');
  s.tube('house', c + 1, H + 12.7, -(a + 4), 1, 0.5, 20, 7); s.box('house', c + 1, H + 30, -(a + 4), 5, 1.6, 0.8, { yaw: -0.4 });
  for (const [da, dc, r] of [[45.5, -3, 1.5], [45.5, 4, 1.5], [22, 3.5, 1.3]] as const) { const y = H + (da > 30 ? 16.6 : 12.7); s.tube('white', c + dc, y, -(a + da), r * 0.7, r, r * 0.9, 9); s.tube('white', c + dc, y + r * 0.9, -(a + da), r, 0, r * 0.8, 9); }
  for (const d of [6, 18, 31, 44]) house(s, a + d, a + d + 1.6, c - 5.58, c - 5.5, H + 0.1, 2.3, 'dark');
}

/** A tow tractor (yellow box with a cab) or a fire truck (red). */
function truck(s: Solid<ShipPart>, a: number, c: number, H: number, yaw: number, k: ShipPart = 'yellow'): void {
  s.box(k, c, H + 0.35, -a, 1.9, 0.9, 4.2, { yaw }); s.box(k, c + Math.sin(yaw) * 0.9, H + 1.25, -a + Math.cos(yaw) * 0.9, 1.5, 0.6, 1.2, { yaw }); s.box('dark', c, H, -a, 2, 0.5, 3.2, { yaw });
}

/** Lift platforms (ship frame a0..a1, c from the edge inward), flush with the deck: painted border over a darker plate. */
export const LIFTS: Record<ShipId, { a0: number; a1: number; side: -1 | 1; deep: number }[]> = {
  cvn: [{ a0: 92, a1: 118, side: 1, deep: 15 }, { a0: 176, a1: 202, side: 1, deep: 15 }, { a0: 224, a1: 250, side: 1, deep: 15 }, { a0: 46, a1: 72, side: -1, deep: 15 }],
  kuznetsov: [{ a0: 103, a1: 125, side: 1, deep: 14 }, { a0: 195, a1: 217, side: 1, deep: 14 }],
};

/** Everything about a ship that does not move and is not part of the landing or launch lesson. */
export function shipShape(id: ShipId, outline: readonly (readonly [number, number])[]): Solid<ShipPart> {
  const s = new Solid<ShipPart>(), L = SHIP_HULL[id].lengthM, H = SHIPS[id].deckHeightM;
  hull(s, id, outline, H);
  if (id === 'cvn') cvnIsland(s, L, H); else kuzIsland(s, L, H);
  const y = H + 0.07, border = (a0: number, a1: number, c0: number, c1: number, k: ShipPart, w: number) => {
    for (const [p, q, r, t] of [[c0, a0, c0, a1], [c1, a0, c1, a1], [c0, a0, c1, a0], [c0, a1, c1, a1]] as const) s.strip(k, p, -q, r, -t, w, y);
  };
  for (const l of LIFTS[id]) {
    const e = Math.min(...[l.a0, l.a1].map(a => Math.abs(deckEdges(outline, a)[l.side < 0 ? 0 : 1]))) - 0.6, c0 = l.side * (e - l.deep), c1 = l.side * e;
    s.quad('lift', at(l.a0, Math.min(c0, c1), H + 0.04), at(l.a0, Math.max(c0, c1), H + 0.04), at(l.a1, Math.max(c0, c1), H + 0.04), at(l.a1, Math.min(c0, c1), H + 0.04));
    border(l.a0, l.a1, c0, c1, 'yellow', 0.35);
  }
  if (id === 'cvn') {
    // Number on the bow, read from ahead; vehicles in front of the island; four self-defence mounts on the sponsons.
    digits('71', (x0, y0, x1, y1) => s.strip('white', 3 - x0 * 4.6 + 1, -(L - 20 - y0 * 5), 3 - x1 * 4.6 + 1, -(L - 20 - y1 * 5), 1.3, y));
    truck(s, 150, 21.5, H, 0.2); truck(s, 158, 22, H, 1.2); truck(s, 112, 21, H, -0.3, 'red'); truck(s, 212, 19.5, H, 1.5);
    s.box('yellow', 24.5, H, -124, 3, 2.6, 9, { yaw: 0.1 }); s.box('yellow', 24.2, H + 2.6, -128, 0.8, 7, 0.8); s.box('yellow', 24.2, H + 9, -124.5, 0.6, 0.6, 9);
  } else {
    truck(s, 132, 17, H, 0.3); truck(s, 186, 18, H, 1.4); truck(s, 60, 14, H, 0.1, 'red');
    // Covers of the missile cells ahead of the island are flush with the deck: a faint grid.
    for (let i = 0; i < 6; i++) s.strip('lift', -4 + i * 1.6, -(L - 72), -4 + i * 1.6, -(L - 62), 0.9, y);
  }
  for (const [a, side] of [[L * 0.1, 1], [L * 0.13, -1], [L * 0.86, 1]] as const) {
    const c = deckEdges(outline, a)[side < 0 ? 0 : 1] + side * 2.6;
    s.box('edge', c, H - 3.4, -a, 4.6, 1, 6.5); s.tube('white', c, H - 2.4, -a, 0.75, 0.75, 1.9, 8); s.box('dark', c, H - 1.6, -a - side * 0.2, 0.4, 0.4, 2.4);
  }
  return s;
}

/** Parked jets, clear of the landing area, the catapults, the take-off runs and the shooter's camera (checked in carrierMesh.test.ts). */
export function parkingSpots(id: ShipId): Spot[] {
  const H = SHIPS[id].deckHeightM, nose = -72 * Math.PI / 180;
  const rows: [number, number][] = id === 'cvn'
    ? [[32, 26], [50, 28.5], [68, 29.5], [188, 29.5], [204, 29.5], [220, 29.5]]
    : [[34, 22], [52, 25], [70, 26.5], [88, 26.5]];
  return rows.map(([a, c]) => ({ x: c, y: H, z: -a, heading: nose }));
}
