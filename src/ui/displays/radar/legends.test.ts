/** [OWNER: displays] Pushbutton legends and colours of the radar pages, and numbers beside contacts that never print over each other. */
import { describe, expect, it } from 'vitest';
import type { FighterId } from '../../../data/types';
import type { RadarPicture } from '../../../sim/types';
import type { Theme } from '../../theme';
import { MissileClock } from '../glyphs';
import { highlightNote } from '../geometry';
import { hornetOsbAnchor, type Osb } from '../hornet/ddi';
import type { Gfx } from '../surface';
import { drawContactLabels, type ContactLabel, type FrameCtx, type PicTrack } from './common';
import { drawMfd, hornetLegends } from './mfd';

const D = Math.PI / 180;
const track = (patch: Partial<PicTrack> = {}): PicTrack => ({
  targetId: 'c1', label: 'T1', az: 0, range: 74000, alt: 9000, relHeading: Math.PI, speed: 270, aspectDeg: 0,
  closure: 500, firm: true, coasting: false, designation: null, designationIndex: -1, locked: false, friendly: false,
  missiles: [], ...patch,
});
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
  const texts: { s: string; x: number; y: number; color: string }[] = [];
  const shapes: { name: string; color: string }[] = [];
  let px = 10, color = '';
  const ctx = new Proxy({}, { get: (_t, p) => (p === 'font' ? `${px}px mono` : () => undefined), set: () => true });
  const g: unknown = new Proxy({ u, ctx }, {
    get(t, p) {
      if (p in t) return t[p as keyof typeof t];
      if (p === 'font') return (size: number, _w?: number, min = 9) => { px = Math.max(min, size * u); return px; };
      if (p === 'measure') return (s: string) => s.length * px * 0.65;
      if (p === 'text' || p === 'boxText') return (s: string, x: number, y: number) => { texts.push({ s, x, y, color }); };
      return (...a: unknown[]) => { if (p === 'ink') color = String(a[0]); else shapes.push({ name: String(p), color }); return g; };
    },
  });
  return { g: g as Gfx, texts, shapes };
}
function render(aircraft: FighterId, size: number, patch: Partial<RadarPicture> = {}) {
  const { g, texts, shapes } = recorder(size / 100);
  const f: FrameCtx = {
    g, th: new Proxy({}, { get: (_t, p) => `#${String(p)}` }) as Theme, S: size, W: size, H: size, u: size / 100, ox: 0, oy: 0,
    pic: picture(aircraft, patch), units: 'imperial', aircraft, now: 0, hits: [], clock: new MissileClock(), ownHeading: 0,
    opts: { format: 'mfd', units: null, aircraft: null, nonFriendly: 'unknown', tidStab: 'aircraft', glow: 0, color: null, manualCursor: false },
  };
  drawMfd(f);
  return Object.assign(texts, { shapes });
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

describe('colours', () => {
  const alt = (jet: FighterId, t: PicTrack) => render(jet, 400, { mode: 'tws', tracks: [t] }).find(x => x.s === '30')?.color;
  it('draws the Viper FCR as its guide does: yellow track, white once picked, white text, cyan scales', () => {
    expect(alt('f16c', track())).toBe('#symHi');
    expect(alt('f16c', track({ firm: false }))).toBe('#missile');
    expect(alt('f16c', track({ designation: 'primary', designationIndex: 0 }))).toBe('#missile');
    expect(alt('f16c', track({ designation: 'secondary', designationIndex: 1 }))).toBe('#missile');
    expect(alt('f16c', track({ dl: 'hostile' }))).toBe('#hostile');
    const t = render('f16c', 400);
    for (const s of ['CRM', 'RWS', '4B', '80']) expect(t.find(x => x.s === s)?.color).toBe('#missile');
    expect(t.shapes.filter(s => s.name === 'segs').some(s => s.color === '#datalink')).toBe(true);
    expect([...t, ...t.shapes].some(x => x.color === '#sym')).toBe(false);
  });
  it('leaves the Hornet page one green and says where the yellow is ours', () => {
    expect(render('fa18c', 400).every(x => x.color === '#sym')).toBe(true);
    for (const jet of ['su27', 'su33', 'j11a', 'mig29s', 'f15c', 'fa18c', 'f14b', 'm2000c'] as const) expect(highlightNote(jet)).toMatch(/trainer's aid/);
    for (const jet of ['f16c', 'jf17'] as const) expect(highlightNote(jet)).toBeNull();
  });
});

describe('numbers beside contacts', () => {
  const overlaps = (t: { s: string; x: number; y: number }[], px: number) =>
    t.some((a, i) => t.slice(i + 1).some(b => Math.abs(a.x - b.x) < ((a.s.length + b.s.length) / 2) * px * 0.65 && Math.abs(a.y - b.y) < px * 0.9));
  const label = (text: string, x: number, prio: number): ContactLabel => ({ text, x, y: 95, cy: 100, prio, color: '#fff' });

  it('moves a second number to the other side of its contact and drops a third', () => {
    const { g, texts } = recorder(1.88);
    drawContactLabels({ g }, [label('33', 104, 1), label('31', 100, 3), label('36', 96, 2)], 2.4);
    expect(texts.map(t => t.s)).toEqual(['31', '36']);
    expect(texts[0].y).toBe(95);
    expect(texts[1].y).toBe(105);
  });
  it('keeps the four altitudes of a wall readable in the 188 px lesson screen', () => {
    const tracks = [-9, -3, 3, 9].map((az, i) => track({ targetId: `c${i}`, az: az * D, alt: 9000 + i * 600, designation: i === 1 ? 'primary' : null, designationIndex: i === 1 ? 0 : -1 }));
    for (const jet of ['f16c', 'jf17'] as const) {
      const alts = render(jet, 188, { mode: 'tws', tracks }).filter(t => ['30', '31', '33', '35'].includes(t.s));
      expect(alts.length).toBeGreaterThanOrEqual(2);
      expect(alts.map(t => t.s)).toContain('31'); // the primary (9600 m) always keeps its number
      expect(overlaps(alts, 9)).toBe(false);
    }
  });
  it('replaces the cursor scan heights with the contact numbers when the cursor is on a contact', () => {
    const t = track({ designation: 'primary', designationIndex: 0 });
    const on = render('fa18c', 400, { mode: 'tws', tracks: [t], cursor: { az: t.az, range: t.range } }).map(x => x.s);
    const away = render('fa18c', 400, { mode: 'tws', tracks: [t] }).map(x => x.s);
    for (const s of ['49', '10']) { expect(away).toContain(s); expect(on).not.toContain(s); }
    expect(on).toContain('30');
  });
});
