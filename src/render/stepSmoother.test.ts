import { describe, expect, it } from 'vitest';
import { FLIGHT_OPS } from '../data/flightOps';
import { createFlightOpsState, FLIGHT_OPS_DT, stepFlightOps } from '../sim/flightOps';
import { StepSmoother } from './flightOps/stepSmoother';

/** Fly a carrier approach hands off and draw it at `hz`; returns how far jet and ship moved in each picture. */
function draw(hz: number, frames: number, smooth: boolean) {
  const d = FLIGHT_OPS.fa18c, s = createFlightOpsState('fa18c', 'carrierGroove', d), m = new StepSmoother();
  let acc = 0, last: { x: number; z: number; sx: number; sz: number } | null = null;
  const jet: number[] = [], ship: number[] = [];
  for (let i = 0; i < frames; i++) {
    acc += 1 / hz;
    while (acc >= FLIGHT_OPS_DT) { acc -= FLIGHT_OPS_DT; m.remember(s); stepFlightOps(s, { pitch: 0, roll: 0, throttle: 0.4 }, FLIGHT_OPS_DT, d); }
    const p = smooth ? m.at(s, acc / FLIGHT_OPS_DT) : s, now = { x: p.pos.x, z: p.pos.z, sx: p.ship!.x, sz: p.ship!.z };
    if (last && i > 5) { jet.push(Math.hypot(now.x - last.x, now.z - last.z)); ship.push(Math.hypot(now.sx - last.sx, now.sz - last.sz)); }
    last = now;
  }
  return { jet, ship, s };
}
const spread = (v: number[]) => (Math.max(...v) - Math.min(...v)) / (v.reduce((a, b) => a + b, 0) / v.length);

describe('StepSmoother', () => {
  it('moves jet and ship evenly on 144, 120 and 75 Hz screens', () => {
    for (const hz of [75, 120, 144, 165]) {
      expect(spread(draw(hz, 300, false).jet), `${hz} raw`).toBeGreaterThan(0.9);
      const { jet, ship } = draw(hz, 300, true);
      expect(spread(jet), `${hz} jet`).toBeLessThan(0.03);
      expect(spread(ship), `${hz} ship`).toBeLessThan(0.03);
    }
  });

  it('never changes the sim: the same flight step for step with and without it', () => {
    const a = draw(144, 400, true).s, b = draw(144, 400, false).s;
    expect(a).toEqual(b);
  });

  it('draws a restart as it is, and the newest state after clear()', () => {
    const d = FLIGHT_OPS.fa18c, s = createFlightOpsState('fa18c', 'carrierGroove', d), m = new StepSmoother();
    expect(m.at(s, 0.5)).toBe(s);
    m.remember(s);
    s.pos.z -= 500;
    expect(m.at(s, 0.5)).toBe(s);
    s.pos.z += 499;
    expect(m.at(s, 0.5).pos.z).toBeCloseTo(s.pos.z + 0.5, 6);
    m.clear();
    expect(m.at(s, 0.5)).toBe(s);
  });

  it('turns the short way through north', () => {
    const s = createFlightOpsState('fa18c', 'carrierGroove', FLIGHT_OPS.fa18c), m = new StepSmoother();
    s.heading = 6.27; m.remember(s); s.heading = 0.01;
    const h = m.at(s, 0.5).heading;
    expect(Math.cos(h)).toBeCloseTo(1, 3);
  });
});
