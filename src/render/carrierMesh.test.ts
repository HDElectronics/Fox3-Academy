import { describe, expect, it } from 'vitest';
import { SHIPS } from '../data/ships';
import { landingToWorld, createFlightOpsState } from '../sim/flightOps';
import { FLIGHT_OPS } from '../data/flightOps';
import { Color, Vector3 } from 'three';
import { CarrierMesh, WAKE, deckOutline, landingLocal, landingPaint, lensCell, shipLocal, shipToLanding, wakeStrip } from './flightOps/carrier';
import type { Palette } from './palette';
import { SHIP_HULL } from '../data/ships';
import { CAT_TRACK_M, catTracks, launchPositions } from './flightOps/launchDeck';
import { deckEdges, digits, LIFTS, parkingSpots, shipShape, waterlineHalf } from './flightOps/carrierShape';
import { JET_DIMENSIONS } from './jets';
import { Airfield, APRON, FOOTPRINTS, TAXI_X, TOWER, treeSpots } from './flightOps/airfield';
import { RUNWAY } from '../sim/flightOps/types';
import { flattenAlongSun } from './castShadow';
import { DECK_EYE } from './flightOps/scene';

/** Point in polygon (ship frame a, c). */
function inside(poly: [number, number][], a: number, c: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ai, ci] = poly[i]!, [aj, cj] = poly[j]!;
    if ((ci > c) !== (cj > c) && a < ((aj - ai) * (c - ci)) / (cj - ci) + ai) hit = !hit;
  }
  return hit;
}

describe('carrier mesh helpers (#26)', () => {
  it('maps the landing frame to the ship like the sim does', () => {
    const s = createFlightOpsState('fa18c', 'carrierGroove', FLIGHT_OPS.fa18c);
    const ang = SHIPS.cvn.angledDeckDeg.value;
    for (const [u, v] of [[0, 0], [120, 0], [200, -13], [60, 13]] as const) {
      // Ship heading north at the start: ship-local x = east, z = south, relative to the ramp.
      const w = landingToWorld(s, u, v), l = landingLocal(u, v, ang);
      expect(l.x).toBeCloseTo(w.x - s.ship!.x, 6);
      expect(l.z).toBeCloseTo(w.z - s.ship!.z, 6);
    }
    const back = shipToLanding(100, -20, ang);
    const loc = landingLocal(back.u, back.v, ang), sh = shipLocal(100, -20);
    expect(loc.x).toBeCloseTo(sh.x, 6);
    expect(loc.z).toBeCloseTo(sh.z, 6);
    // The angled deck runs to port (x < 0 going forward).
    expect(landingLocal(200, 0, ang).x).toBeLessThan(0);
  });

  it('keeps the whole landing area on the deck, and draws four wires with the target wire marked', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const ship = SHIPS[id];
      const poly = deckOutline(id);
      const t = ship.angledDeckDeg.value * Math.PI / 180, hw = ship.landingAreaWidthM / 2;
      for (const [u, v] of [[5, -hw], [5, hw], [ship.landingAreaLengthM, -hw], [ship.landingAreaLengthM, hw]]) {
        const a = u! * Math.cos(t) + v! * Math.sin(t), c = -u! * Math.sin(t) + v! * Math.cos(t);
        expect(inside(poly, a, c), `${id} ${u},${v}`).toBe(true);
      }
      const paint = landingPaint(ship, 3);
      expect(paint.filter(p => p.kind === 'wire' || p.kind === 'target')).toHaveLength(ship.wires.value);
      const target = paint.find(p => p.kind === 'target')!;
      expect(target.u0).toBe(ship.firstWireFromRampM.value + 2 * ship.wireSpacingM.value);
      expect(paint.filter(p => p.kind === 'edge')).toHaveLength(2);
    }
  });

  it('puts the ball on the lens: clamped, red in the low cells, off without a ball', () => {
    const b = { glideDevDeg: 0, lineupDevDeg: 0, luna: null, waveoffLights: false, cutLights: false };
    expect(lensCell(null)).toBeNull();
    expect(lensCell({ ...b, cell: 0 })).toEqual({ cell: 0, red: false });
    expect(lensCell({ ...b, cell: -4 })).toEqual({ cell: -4, red: true });
    expect(lensCell({ ...b, cell: 12 })).toEqual({ cell: 5, red: false });
  });

  it('draws a wake astern that widens and fades, on the sea behind the ship', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const rows = wakeStrip(id);
      expect(rows[0]!.a).toBeCloseTo(0, 9);
      expect(rows.at(-1)!.a).toBeCloseTo(-WAKE.lengthM, 6);
      expect(rows.at(-1)!.alpha).toBeCloseTo(0, 6);
      for (let i = 1; i < rows.length; i++) {
        expect(rows[i]!.a).toBeLessThan(rows[i - 1]!.a);
        expect(rows[i]!.hw).toBeGreaterThan(rows[i - 1]!.hw);
        expect(rows[i]!.alpha).toBeLessThan(rows[i - 1]!.alpha);
      }
      const palette = new Proxy({}, { get: () => new Color(0.5, 0.5, 0.5) }) as Palette;
      const m = new CarrierMesh(palette, id);
      const wake = m.getObjectByName('flightOps:wake') as import('three').Mesh;
      wake.geometry.computeBoundingBox();
      const bb = wake.geometry.boundingBox!;
      expect(bb.min.z).toBeGreaterThanOrEqual(0);           // astern of the ramp (+z is aft)
      expect(bb.max.y).toBeLessThan(1);                       // on the sea, well below the deck
      m.dispose();
    }
  });
});

const grey = new Proxy({}, { get: () => new Color(0.5, 0.5, 0.5) }) as Palette;

describe('ship shape', () => {
  /** Every vertex that stands on or above the deck, ship frame. */
  const standing = (id: 'cvn' | 'kuznetsov') => {
    const H = SHIPS[id].deckHeightM, out: { a: number; c: number; h: number }[] = [];
    for (const g of shipShape(id, deckOutline(id)).build().values()) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > H + 0.3) out.push({ a: -p.getZ(i), c: p.getX(i), h: p.getY(i) - H });
      g.dispose();
    }
    return out;
  };

  it('leaves the landing area, the catapults, the take-off runs and the way over the ramp free', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const ship = SHIPS[id], ang = ship.angledDeckDeg.value, hw = ship.landingAreaWidthM / 2;
      for (const v of standing(id)) {
        const l = shipToLanding(v.a, v.c, ang);
        // Nothing within 4 m of the landing area, and nothing under a jet's wing over the ramp.
        if (l.u > -40 && l.u < ship.landingAreaLengthM + 40) expect(Math.abs(l.v), `${id} ${v.a.toFixed(0)},${v.c.toFixed(0)}`).toBeGreaterThan(hw + 4);
      }
      const half = JET_DIMENSIONS[id === 'cvn' ? 'f14b' : 'su33'].span / 2;
      const runs = id === 'cvn' ? catTracks(id).map(t => ({ c: t.c, a0: t.a0 - 8, a1: t.a1 })) : launchPositions(id).map(p => ({ c: p.c, a0: p.a - 12, a1: p.a + p.runM }));
      for (const v of standing(id)) for (const r of runs) if (v.a > r.a0 && v.a < r.a1) expect(Math.abs(v.c - r.c), `${id} run ${r.c}`).toBeGreaterThan(half);
      expect(CAT_TRACK_M).toBe(95);
    }
  });

  it('parks jets on the deck, clear of the landing area, the runs and each other', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const jet = JET_DIMENSIONS[id === 'cvn' ? 'fa18c' : 'su33'], ship = SHIPS[id], spots = parkingSpots(id), half = JET_DIMENSIONS.su33.span / 2;
      const corners = (s: typeof spots[number]) => [[0, -0.5], [0, 0.5], [-0.5, 0.1], [0.5, 0.1]].map(([x, z]) => {
        const c = Math.cos(s.heading), n = Math.sin(s.heading), px = x! * jet.span, pz = z! * jet.length;
        return { a: -(s.z + px * n + pz * c), c: s.x + px * c - pz * n };
      });
      for (const s of spots) {
        expect(inside(deckOutline(id), -s.z, s.x)).toBe(true);
        for (const p of corners(s)) {
          expect(Math.abs(shipToLanding(p.a, p.c, ship.angledDeckDeg.value).v)).toBeGreaterThan(ship.landingAreaWidthM / 2 + 1);
          for (const r of id === 'cvn' ? catTracks(id).map(t => ({ c: t.c, a0: t.a0, a1: t.a1 })) : launchPositions(id).map(q => ({ c: q.c, a0: q.a - 8, a1: q.a + q.runM }))) {
            if (p.a > r.a0 && p.a < r.a1) expect(Math.abs(p.c - r.c)).toBeGreaterThan(half);
          }
        }
        for (const o of spots) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(jet.span);
      }
      for (const l of LIFTS[id]) expect(l.a1 - l.a0).toBeGreaterThan(jet.length);
    }
  });

  it('keeps parked jets out of the shooter camera and out of its view of the held jet', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const holds = id === 'cvn' ? catTracks(id).map(t => ({ a: t.a0, c: t.c })) : launchPositions(id).map(p => ({ a: p.a, c: p.c }));
      for (const h of holds) {
        const side = h.c >= 0 ? 1 : -1, eye = { a: h.a + DECK_EYE.ahead, c: h.c + side * DECK_EYE.beside };
        for (const s of parkingSpots(id)) for (let k = 0; k <= 1; k += 0.1) {
          expect(Math.hypot(eye.a + (h.a - eye.a) * k + s.z, eye.c + (h.c - eye.c) * k - s.x), `${id} ${h.a} ${s.z}`).toBeGreaterThan(12);
        }
      }
    }
  });

  it('has a hull that is narrow at the waterline and meets the deck edge', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const L = SHIP_HULL[id].lengthM, o = deckOutline(id);
      for (const a of [10, L * 0.3, L * 0.5, L * 0.8]) { const [p, q] = deckEdges(o, a); expect(p).toBeLessThan(0); expect(q).toBeGreaterThan(waterlineHalf(id, a) * 0.95); }
      expect(waterlineHalf(id, L)).toBe(0);
    }
    let bars = 0; digits('71', () => bars++); expect(bars).toBe(5);
  });

  it('stays inside the drawing budget', () => {
    for (const id of ['cvn', 'kuznetsov'] as const) {
      const m = new CarrierMesh(grey, id);
      let draws = 0; m.traverse(o => { if ((o as import('three').Mesh).isMesh && !m.deckShadows.getObjectById(o.id)) draws++; });
      expect(m.triangles).toBeLessThan(6000);
      expect(draws).toBeLessThan(40);
      m.dispose();
    }
  });
});

describe('airfield', () => {
  it('keeps every building off the runway, the taxiway and the flight path', () => {
    for (const [x0, x1, z0, z1] of FOOTPRINTS) {
      expect(x0 < x1 && z0 < z1).toBe(true);
      expect(Math.min(Math.abs(x0), Math.abs(x1))).toBeGreaterThan(200);
      expect(x1 < TAXI_X - 20 || x0 > 0).toBe(true);
      expect(z1).toBeLessThan(0);
    }
    // The apron lies between the hangars and the taxiway; the Tower camera (250, 35) is in front of the cab.
    expect(APRON.x1).toBeLessThan(TAXI_X - 11);
    expect(TOWER.x - 7).toBeGreaterThan(250);
    for (const [x, z] of treeSpots(RUNWAY.lengthM)) { expect(x < -470 || x > 320).toBe(true); expect(Math.abs(z + RUNWAY.lengthM / 2)).toBeLessThan(RUNWAY.lengthM); }
  });

  it('stays inside the drawing budget and frees everything', () => {
    const f = new Airfield(grey, { lengthM: RUNWAY.lengthM, widthM: RUNWAY.widthM, parked: 'f16c' });
    expect(f.triangles).toBeLessThan(5000);
    f.dispose();
    expect(f.parent).toBeNull();
  });
});

describe('flattenAlongSun', () => {
  it('puts the shadow on the surface, away from the sun, longer for higher things', () => {
    const m = flattenAlongSun({ x: 0.6, y: 0.5, z: 0 }, 20, 0.2), at = (x: number, y: number) => new Vector3(x, y, 3).applyMatrix4(m);
    expect(at(5, 20).x).toBeCloseTo(5, 6);
    expect(at(5, 30).x).toBeCloseTo(5 - 12, 6);
    expect(at(5, 30).y).toBeCloseTo(20.2, 2);
    expect(at(5, 30).z).toBeCloseTo(3, 6);
  });
});
