import { describe, expect, it, vi } from 'vitest';
import type { RadarPicture } from '../../../sim/types';
import type { Theme } from '../../theme';
import { MissileClock } from '../glyphs';
import type { Gfx } from '../surface';
import type { FrameCtx, PicTrack } from './common';
import { drawRuHud } from './ruHud';

const track = (patch: Partial<PicTrack> = {}): PicTrack => ({
  targetId: 'contact', label: '1', az: 0, range: 40000, alt: 6000, relHeading: 0,
  speed: 250, aspectDeg: 0, closure: 500, firm: false, coasting: false,
  designation: null, designationIndex: -1, locked: false, friendly: false, missiles: [], ...patch,
});

function render(size: number, patch: Partial<RadarPicture> = {}) {
  const circle = vi.fn<(x: number, y: number, radius: number, fill?: boolean) => void>();
  const text = vi.fn<(s: string, x: number, y: number, align?: string) => void>();
  const poly = vi.fn<(pts: number[], close?: boolean, fill?: boolean) => void>();
  const g = { circle, ink: vi.fn(), segs: vi.fn(), font: vi.fn(), text,
    reset: vi.fn(), line: vi.fn(), poly } as unknown as Gfx;
  const pic: RadarPicture = {
    t: 0, ownerId: 'own', aircraftType: 'su27', units: 'metric', ownHeading: 0,
    mode: 'tws', modeLabel: 'СНП', rangeScale: 80000, gimbalAz: Math.PI / 3,
    scan: { azCenter: 0, azHalf: Math.PI / 6, elCenter: 0, bars: 4, beamAz: 0, beamEl: 0, bar: 0, frameTime: 4 },
    altCoverage: { top: 10000, bottom: 2000, atRange: 40000 }, ownAlt: 6000, ownSpeed: 250,
    bricks: [], strobes: [], ownJamming: false, datalink: [], tracks: [track()], stt: null, weapon: null, dlz: null, shootCue: false,
    cueLabel: '', launchBlockedReason: '', missilesInFlight: [], cursor: { az: 0, range: 30000 }, ...patch,
  };
  const f: FrameCtx = {
    g, th: { sym: '#00ff00', symHi: '#ccffcc' } as Theme,
    S: size, W: size, H: size, u: size / 100, ox: 0, oy: 0, pic,
    units: 'metric', aircraft: pic.aircraftType, now: 0, hits: [], clock: new MissileClock(), ownHeading: pic.ownHeading,
    opts: { format: 'ru-hud', units: null, aircraft: null, nonFriendly: 'unknown', tidStab: 'aircraft',
      glow: 0, color: null, manualCursor: true },
  };
  const mapping = drawRuHud(f);
  return { texts: text.mock.calls, polys: poly.mock.calls.map(c => c[0]), circles: circle.mock.calls, dots: circle.mock.calls.filter(call => call[3] === true), f, mapping };
}

describe('Russian HUD contact readability', () => {
  it.each(['brick', 'track', 'locked-track', 'standalone-stt'] as const)(
    'keeps %s dots visible and separated in a 230px bezel', state => {
      const target = track({ locked: state === 'locked-track' });
      const { dots, f, mapping } = render(230, {
        tracks: state === 'track' || state === 'locked-track' ? [target] : [],
        bricks: state === 'brick' ? [{ key: 'return', targetId: 'contact', az: 0, range: 40000, alt: 6000, age: 0, fade: 1 }] : [],
        stt: state === 'standalone-stt' ? { targetId: 'contact', az: 0, range: 40000, alt: 6000, aspectDeg: 0, closure: 500, lost: false, hoj: false } : null,
      });
      expect(dots).toHaveLength(2);
      const [left, right] = dots;
      // A 3.5px minimum diameter addresses the original 2.53px marks at this size.
      expect(left[2] * 2).toBeGreaterThanOrEqual(3.5);
      expect(right[0] - left[0] - left[2] - right[2]).toBeGreaterThan(1);
      const center = mapping.toScreen(0, 40000);
      expect((left[0] + right[0]) / 2).toBeCloseTo(center.x);
      expect(left[1]).toBeCloseTo(center.y);
      expect(f.hits[0]).toMatchObject({ id: 'contact', x: center.x, y: center.y });
    },
  );

  it.each([160, 230, 320, 460])('preserves the distinct friendly IFF row at %ipx', size => {
    const { dots } = render(size, { tracks: [track({ friendly: true })] });
    expect(dots).toHaveLength(4);
    const [left, right, upperLeft, upperRight] = dots;
    expect(upperLeft[0]).toBe(left[0]);
    expect(upperRight[0]).toBe(right[0]);
    expect(left[1] - upperLeft[1]).toBeGreaterThan(left[2] * 2);
    expect(dots.every(dot => dot[2] === left[2])).toBe(true);
  });

  it('bounds the small-display boost and retains proportional sizing on larger displays', () => {
    expect(render(160).dots[0][2]).toBeLessThanOrEqual(0.55 * 1.6 * 1.5);
    for (const size of [320, 460, 800]) {
      const [left, right] = render(size).dots;
      expect(left[2]).toBeCloseTo(0.55 * size / 100);
      expect(right[0] - left[0]).toBeCloseTo(1.7 * size / 100);
    }
  });

  it('does not turn the enlarged contact row into a lock cue', () => {
    expect(render(230).circles.every(circle => circle[3] === true)).toBe(true);
    const locked = render(230, { tracks: [track({ locked: true })] });
    expect(locked.circles.filter(circle => circle[3] !== true)).toHaveLength(1);
    expect(locked.dots).toHaveLength(2);
  });
});

describe('Russian HUD layout (ED Su-27 figs. 48 and 50, MiG-29 figs. 38 and 39)', () => {
  /** The radar cursor: the one closed four-point box centred on the cursor position. */
  const box = (r: ReturnType<typeof render>) => {
    const c = r.mapping.toScreen(0, 30000);
    const p = r.polys.find(q => q.length === 8 && Math.abs((q[0] + q[2]) / 2 - c.x) < 0.01 && Math.abs((q[1] + q[5]) / 2 - c.y) < 0.01);
    return p ? { w: p[2] - p[0], h: p[5] - p[1] } : null;
  };
  it('draws the cursor as a flat box, wide enough to hold a contact, and 8° wide on the MiG-29', () => {
    const su = box(render(400))!, mig = box(render(400, { aircraftType: 'mig29s' }))!;
    expect(su.w).toBeGreaterThan(su.h * 1.5);
    expect(mig.w).toBeCloseTo((0.6 * 400 * 8) / 120); // picture width x 8° of 120°
    expect(mig.w).toBeGreaterThan(mig.h);
    expect(box(render(400, { mode: 'stt' }))).toBeNull();
  });
  it('shows own speed, heading in tens of degrees and altitude along the top', () => {
    const top = render(400, { ownHeading: Math.PI, ownSpeed: 250, ownAlt: 6123 }).texts.filter(c => c[2] < 400 * 0.08).map(c => c[0]);
    expect(top).toEqual(expect.arrayContaining(['900', '6120', '17', '18', '19']));
  });
  it('centres the set range under the coverage bar, and drops both in a lock', () => {
    const scan = render(400).texts.find(c => c[0] === '30');
    expect(scan?.[1]).toBeCloseTo(render(400).mapping.toScreen(0, 0).x);
    expect(render(400, { mode: 'stt' }).texts.some(c => c[0] === '30')).toBe(false);
  });
  it('labels an emitting radar ИЗЛ on the Flankers and РЛ on the MiG-29', () => {
    expect(render(400).texts.map(c => c[0])).toContain('ИЗЛ');
    const mig = render(400, { aircraftType: 'mig29s' }).texts.map(c => c[0]);
    expect(mig).toContain('РЛ');
    expect(mig).not.toContain('ИЗЛ');
  });
});
