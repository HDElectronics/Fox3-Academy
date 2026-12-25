/** [OWNER: displays] Pushbutton legends of the radar pages. */
import { describe, expect, it } from 'vitest';
import type { FighterId } from '../../../data/types';
import type { RadarPicture } from '../../../sim/types';
import type { Theme } from '../../theme';
import { MissileClock } from '../glyphs';
import { hornetOsbAnchor, type Osb } from '../hornet/ddi';
import type { Gfx } from '../surface';
import type { FrameCtx } from './common';
import { drawMfd, hornetLegends } from './mfd';

const D = Math.PI / 180;
const picture = (aircraftType: FighterId, patch: Partial<RadarPicture> = {}): RadarPicture => ({
  t: 3, ownerId: 'own', aircraftType, units: 'imperial', ownHeading: 0,
  mode: 'rws', modeLabel: 'RWS', rangeScale: 148160, gimbalAz: 70 * D,
  scan: { azCenter: 0, azHalf: 70 * D, elCenter: 0, bars: 4, beamAz: 0, beamEl: 0, bar: 0, frameTime: 4 },
  altCoverage: { top: 15000, bottom: 3000, atRange: 74000 }, ownAlt: 9000, ownSpeed: 270,
  bricks: [], strobes: [], ownJamming: false, datalink: [], tracks: [], stt: null, weapon: null, dlz: null, shootCue: false,
  cueLabel: '', launchBlockedReason: '', missilesInFlight: [], cursor: { az: -40 * D, range: 30000 }, ...patch,
});

/** A Gfx that records text with its place; a character is 0.65 of the font size wide, as B612 Mono is. */
function recorder(u: number) {
  const texts: { s: string; x: number; y: number }[] = [];
  let px = 10;
  const ctx = new Proxy({}, { get: (_t, p) => (p === 'font' ? `${px}px mono` : () => undefined), set: () => true });
  const g: unknown = new Proxy({ u, ctx }, {
    get(t, p) {
      if (p in t) return t[p as keyof typeof t];
      if (p === 'font') return (size: number, _w?: number, min = 9) => { px = Math.max(min, size * u); return px; };
      if (p === 'measure') return (s: string) => s.length * px * 0.65;
      if (p === 'text' || p === 'boxText') return (s: string, x: number, y: number) => { texts.push({ s, x, y }); };
      return () => g;
    },
  });
  return { g: g as Gfx, texts };
}
function render(aircraft: FighterId, size: number, patch: Partial<RadarPicture> = {}) {
  const { g, texts } = recorder(size / 100);
  const f: FrameCtx = {
    g, th: new Proxy({}, { get: (_t, p) => `#${String(p)}` }) as Theme, S: size, W: size, H: size, u: size / 100, ox: 0, oy: 0,
    pic: picture(aircraft, patch), units: 'imperial', aircraft, now: 0, hits: [], clock: new MissileClock(), ownHeading: 0,
    opts: { format: 'mfd', units: null, aircraft: null, nonFriendly: 'unknown', tidStab: 'aircraft', glow: 0, color: null, manualCursor: false },
  };
  drawMfd(f);
  return texts;
}
const pbs = (patch: Partial<RadarPicture>) => Object.fromEntries(hornetLegends(picture('fa18c', patch)).map(l => [l.pb, l.text]));

describe('Hornet radar page legends (ED F/A-18C guide figs. 82, 83 and the TWS figure, pp. 162-174)', () => {
  it('puts every RWS legend at its DCS pushbutton', () => {
    expect(pbs({})).toEqual({
      1: 'INTL', 5: 'RWS', 6: '4B 1', 7: 'SIL', 8: 'ERASE', 13: 'SET', 14: 'RSET', 15: 'NCTR', 16: 'DATA', 17: 'CHAN', 19: '140°', 20: 'MODE',
    });
  });
  it('changes to the TWS and STT legends', () => {
    const tws = pbs({ mode: 'tws', modeLabel: 'TWS' });
    expect(tws).toMatchObject({ 5: 'TWS', 8: 'HITS', 9: 'RAID', 13: 'MAN', 20: 'EXP' });
    expect(tws[17]).toBeUndefined();
    const stt = pbs({ mode: 'stt', modeLabel: 'STT' });
    expect(stt).toMatchObject({ 5: 'STT', 8: 'ERASE', 14: 'RSET', 15: 'NCTR' });
    for (const pb of [7, 13, 19]) expect(stt[pb]).toBeUndefined();
  });
  it('draws the mode at PB5, upper left, where the lessons say it is', () => {
    const size = 400, t = render('fa18c', size, { mode: 'tws', modeLabel: 'TWS' });
    const mode = t.find(x => x.s === 'TWS')!, a = hornetOsbAnchor(5 as Osb, size);
    expect(mode.x).toBeCloseTo(a.x);
    expect(mode.y).toBeCloseTo(a.y);
    expect(mode.y).toBeLessThan(size * 0.3);
  });
  it('drops the legends it does not model on a small screen, never the working ones', () => {
    const small = render('fa18c', 188).map(x => x.s), large = render('fa18c', 400).map(x => x.s);
    for (const s of ['RWS', '4B 1', '140°']) { expect(small).toContain(s); expect(large).toContain(s); }
    for (const s of ['SIL', 'ERASE', 'DATA', 'CHAN']) { expect(small).not.toContain(s); expect(large).toContain(s); }
    expect(render('jf17', 188).map(x => x.s)).not.toContain('SMS');
  });
});
