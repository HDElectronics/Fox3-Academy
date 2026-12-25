/**
 * [OWNER: displays] Western MFD B-scope: Hornet attack radar (DDI), Viper FCR, JF-17 radar page.
 * Per docs/research/hornet-viper.md and tomcat-thunder-mirage.md:
 *  - Hornet: legends at their DCS pushbuttons (HORNET_LEGENDS, ED guide pp. 162 and 174), framed picture, B-sweep line, elevation caret, HAFU trackfiles (bracket unknown / caret hostile /
 *    hemisphere friendly, rank inside, star = L&S, diamond = DT2, Mach left / altitude right of the
 *    L&S), DLZ RMAX/RNE/RMIN with Vc caret, SHOOT (steady in RMAX, flashing in RNE), fly-out pyramid
 *    with seconds to active then 'A', HUD-style 'xx ACT' -> 'xx TTG'.
 *  - Viper: colours of the ED guide's FCR figures (mfdInk): white legends, cursor, search hits and picked tracks, cyan
 *    scales, yellow for a track nobody has picked yet; CRM / sub-mode / NORM / OVRD / CNTL, range with arrows, 'A6', '4B' on the left, T-scales,
 *    two scan-limit lines, cursor with blue upper / white lower altitude, search squares, 'tank'
 *    tracks with nose line, bug circle, AMRAAM tail (flashes when active, X in the last 8 s),
 *    RPI / RTR / RMIN scale, 'A nn' / 'T nn' for the missile of interest, TOI data line; IFF reply = green circle
 *    with '4' beside the return for 2 s (not written into the track symbol).
 *  - JF-17: mode, crossed STBY, IFF, CNTL on top; azimuth and bars left; range and '*' right; HPT
 *    circle; weapon scale with the NEZ as a bar; HPT data block; 'TOA nn' after launch; IFF green friend, red no reply.
 *  - Datalink (docs/research/ecm-datalink-iff.md §2): Hornet HAFU bottom half = datalink ID, datalink-only HAFUs,
 *    PPLI circles; Viper datalink air tracks (colours community); JF-17 colours and boxed off-radar symbols
 *    (community). See drawMfdDatalink. Datalink entries are never pickable.
 */
import { D2R, R2D } from '../../../sim/math';
import { mach } from '../../../sim/atmosphere';
import type { RadarPicture } from '../../../sim/types';
import { blinkOn } from '../surface';
import { brick, caretRight, diamond, stick, star, triUp, xMark } from '../glyphs';
import { drawHornetLegend, drawHornetOsbTicks, hornetOsbAnchor, type LegendOpts, type Osb as Pb } from '../hornet/ddi';
import {
  aspectSide, aspectTens, bscopeToScreen, fmtAltK, fmtClosure, fmtRangeShort, fmtScale, hornetWeapon, mfdFamily, rangeUnit,
  screenToBscope, secs, speedVal, viperAzLegend, viperWeapon, type MfdFamily, type Rect,
} from '../geometry';
import {
  X, Y, brickAlpha, cursorOnContact, dlAlpha, dlOnly, drawContactLabels, hit, hitAlong, jamLock, labelPrio, missileOfInterest, missilePhase, missilesAt,
  primaryTrack, rangeY, rangedStt, stickLen, strobeAlpha, visibleCoast, type ContactLabel, type DlzMarks, type FrameCtx, type Mapping, type PicTrack,
} from './common';

const OSB_POS = [20, 35, 50, 65, 80];

/**
 * Below this side (CSS px) a legend can no longer shrink with the page (text stops at about 9 px), so the ones the
 * trainer does not model are left out instead of printing over the picture.
 */
export const FULL_LEGENDS_PX = 260;

/** `off`: printed as in the jet but not modelled here (dropped on a small screen). */
interface Osb { label: string; boxed?: boolean; crossed?: boolean; off?: boolean }

/**
 * Colour roles of an MFD page. The Viper's FCR is a colour page (ED F-16C guide figures, pp. 394, 414, 415, 604): white
 * text, cursor, search targets, system tracks, bug and missile scale; cyan antenna scales and scan limits; yellow track
 * targets. The Hornet page is one green, and the JF-17's colours are not checked against a figure.
 */
export interface MfdInk { text: string; scale: string; search: string; track: string; picked: string; mark: string }
export function mfdInk(f: Pick<FrameCtx, 'th' | 'aircraft' | 'opts'>): MfdInk {
  const { th } = f;
  if (mfdFamily(f.aircraft) === 'viper' && (f.opts.color ?? true))
    return { text: th.missile, scale: th.datalink, search: th.missile, track: th.symHi, picked: th.missile, mark: th.missile };
  return { text: th.sym, scale: th.sym, search: th.sym, track: th.sym, picked: th.sym, mark: th.symHi };
}

export function drawMfd(f: FrameCtx): Mapping {
  const { g, th, pic, u } = f;
  const fam = mfdFamily(f.aircraft);
  const color = f.opts.color ?? fam !== 'hornet';
  const ink = mfdInk(f);
  const plot: Rect = { x: X(f, 13), y: Y(f, 12), w: 71 * u, h: 73 * u };
  const gAz = pic.gimbalAz > 0 ? pic.gimbalAz : 60 * D2R;
  const map = (az: number, r: number) => bscopeToScreen(plot, gAz, pic.rangeScale, az, r);

  drawOsbs(f, fam);
  drawScales(f, fam, plot, map);

  // ---- jam strobes (azimuth only)
  drawMfdStrobes(f, fam, plot, gAz, map);

  // ---- contacts
  for (const b of pic.bricks) {
    if (b.range > pic.rangeScale || Math.abs(b.az) > gAz) continue;
    const p = map(b.az, b.range);
    // IFF on raw hits: the Hornet shows ID only on trackfiles (HAFU); the JF-17 colours a friend green.
    const jfFriend = fam === 'jf17' && color && b.friendly;
    g.ink(jfFriend ? th.ok : ink.search, 0.8, 0.2, brickAlpha(b));
    if (fam === 'hornet') brick(g, p.x, p.y, 2.6 * u, 1.3 * u, true);
    else g.rect(p.x - 0.8 * u, p.y - 0.8 * u, 1.6 * u, 1.6 * u, true);
    // Viper: the reply is a mark near the return, not part of it (the picture keeps it 2 s).
    if (fam === 'viper' && b.friendly) viperIffMark(f, p.x, p.y, 0, brickAlpha(b));
    hit(f, p.x, p.y, b.targetId, 'brick');
  }
  g.reset();

  // ---- datalink entries own radar does not track (never pickable: a launch needs own radar)
  drawMfdDatalink(f, fam, gAz, map, color);

  // Hornet threat rank: non-friendly trackfiles ordered by range (closest = 1). Stylised ranking.
  const ranked = pic.tracks.filter(t => !t.friendly).sort((a, b) => a.range - b.range);
  const rank = new Map(ranked.map((t, i) => [t.targetId, i + 1]));
  const prim = primaryTrack(pic);
  const labels: ContactLabel[] = [];
  const sorted = [...pic.tracks].sort((a, b) => weight(a) - weight(b));
  for (const t of sorted) {
    if (t.range > pic.rangeScale * 1.001 || Math.abs(t.az) > gAz) continue;
    const p = map(t.az, t.range);
    hit(f, p.x, p.y, t.targetId, t.locked ? 'stt' : 'track');
    if (!visibleCoast(f, t)) continue;
    if (fam === 'hornet') drawHafu(f, t, p.x, p.y, rank.get(t.targetId) ?? 0, color);
    else if (fam === 'viper') drawViperTrack(f, t, p.x, p.y, color, labels);
    else drawJfTrack(f, t, p.x, p.y, color, labels);
  }
  drawContactLabels(f, labels, 2.2);
  const stt = rangedStt(pic);
  if (stt && !pic.tracks.some(t => t.targetId === stt.targetId) && stt.range <= pic.rangeScale) {
    const p = map(stt.az, stt.range);
    if (!stt.lost || blinkOn(2, f.now)) {
      g.ink(ink.mark, 1.2, 0.34);
      if (fam === 'hornet') { star(g, p.x, p.y, 1.6 * u); g.circle(p.x, p.y, 2.8 * u); } else g.circle(p.x, p.y, 2.6 * u);
    }
    hit(f, p.x, p.y, stt.targetId, 'stt');
  }
  drawMfdJamLock(f, fam, plot, gAz, map);

  // ---- fly-out cues (missiles in flight at tracks)
  for (const t of pic.tracks) {
    if (!t.missiles.length || t.range > pic.rangeScale) continue;
    for (const m of t.missiles) {
      const k = f.clock.progress(m.missileId, pic.t, m.timeToImpact);
      if (fam === 'hornet') {
        const p = map(t.az, t.range * k);
        g.ink(th.sym, 1, 0.26);
        triUp(g, p.x, p.y - 0.9 * u, 1.8 * u, true);
        g.font(2.3);
        const ph = missilePhase(m);
        g.text(ph === 'toActive' ? secs(m.timeToActive) : ph === 'active' ? 'A' : secs(m.timeToImpact), p.x + 1.8 * u, p.y, 'left');
      }
    }
  }

  // ---- cursor with altitude coverage (hidden in STT: the display shows only the locked target)
  const cp = map(pic.cursor.az, Math.min(pic.cursor.range, pic.rangeScale));
  const showCursor = pic.mode !== 'stt';
  if (showCursor) {
    g.ink(ink.text, 1, 0.32);
    g.segs([cp.x - 0.9 * u, cp.y - 1.6 * u, cp.x - 0.9 * u, cp.y + 1.6 * u, cp.x + 0.9 * u, cp.y - 1.6 * u, cp.x + 0.9 * u, cp.y + 1.6 * u]);
  }
  g.font(2.3);
  const top = fmtAltK(pic.altCoverage.top, f.units), bot = fmtAltK(pic.altCoverage.bottom, f.units);
  const lineH = (parseFloat(g.ctx.font) || 9) * 0.5; // half a line: the two heights stay apart at any size
  if (!showCursor || cursorOnContact(f, cp)) {
    // No scan heights in STT, nor over a contact (the Hornet shows the contact's own numbers there, ED guide p. 158).
  } else if (fam === 'viper') {
    g.ink(color ? th.datalink : th.sym, 0.7, 0.3);
    g.text(top, cp.x + 2 * u, cp.y - lineH, 'left');
    g.ink(color ? th.missile : th.sym, 0.5, 0.3);
    g.text(bot, cp.x + 2 * u, cp.y + lineH, 'left');
  } else if (fam === 'hornet') {
    g.ink(th.sym, 0.7, 0.3);
    g.text(top, cp.x, cp.y - 1.9 * u - lineH);
    g.text(bot, cp.x, cp.y + 1.9 * u + lineH);
  } else {
    g.ink(th.sym, 0.7, 0.3);
    g.text(top, cp.x + 2 * u, cp.y - lineH, 'left');
    g.text(bot, cp.x + 2 * u, cp.y + lineH, 'left');
  }

  // ---- DLZ on the right edge, on the display range scale
  const dm: DlzMarks = { x: X(f, 88.2), side: -1, yBottom: plot.y + plot.h, yTop: plot.y, rangeScale: pic.rangeScale };
  const closure = prim?.closure ?? rangedStt(pic)?.closure ?? null;
  if (pic.dlz) drawMfdDlz(f, fam, dm, closure);

  // ---- data lines
  drawTexts(f, fam, plot, prim);
  g.reset();
  return { toScreen: map, toRadar: (x, y) => screenToBscope(plot, gAz, pic.rangeScale, x, y) };
}

// ------------------------------------------------------------------ jamming

type MapFn = (az: number, r: number) => { x: number; y: number };

/** Hornet AOJ "dugout": a small U at the top edge of the B-scope (ED Hornet guide p. 157). */
function dugout(f: FrameCtx, x: number, top: number): void {
  const { g, u } = f;
  const w = 1.3 * u, h = 2.2 * u;
  g.poly([x - w, top + 0.4 * u, x - w, top + h, x + w, top + h, x + w, top + 0.4 * u], false);
}

/** Viper jam cue: a pair of chevrons at the top of the FCR (ED Viper guide pp. 392–393). */
function chevrons(f: FrameCtx, x: number, top: number): void {
  const { g, u } = f;
  const w = 1.6 * u, h = 1.4 * u, y = top + 0.6 * u;
  for (const dx of [-1 * u, 1 * u]) g.poly([x + dx - w / 2, y + h, x + dx, y, x + dx + w / 2, y + h], false);
}

function strobeMark(f: FrameCtx, fam: MfdFamily, x: number, plot: Rect): void {
  if (fam === 'hornet') dugout(f, x, plot.y);
  else if (fam === 'viper') chevrons(f, x, plot.y);
  else f.g.line(x, plot.y, x, plot.y + plot.h); // JF-17: no symbol found, generic strobe line (not verified)
}

function drawMfdStrobes(f: FrameCtx, fam: MfdFamily, plot: Rect, gAz: number, map: MapFn): void {
  const { g, th, pic } = f;
  const jl = jamLock(pic);
  for (const s of pic.strobes) {
    if (Math.abs(s.az) > gAz || (jl && jl.targetId === s.targetId)) continue;
    const x = map(s.az, 0).x;
    g.ink(fam === 'viper' ? th.caution : th.sym, 0.9, 0.3, strobeAlpha(s));
    strobeMark(f, fam, x, plot);
    if (fam === 'jf17') hitAlong(f, x, plot.y, x, plot.y + plot.h, s.targetId);
    else hit(f, x, plot.y + 1.4 * f.u, s.targetId, 'strobe', 2.4);
  }
  g.reset();
}

/** Jam lock: a line along the bearing and AOJ (Hornet) / HOJ, azimuth only. The Viper and JF-17 lock cue is not verified. */
function drawMfdJamLock(f: FrameCtx, fam: MfdFamily, plot: Rect, gAz: number, map: MapFn): void {
  const { g, th, u, pic } = f;
  const jl = jamLock(pic);
  if (!jl || Math.abs(jl.az) > gAz) return;
  const x = map(jl.az, 0).x;
  if (!jl.lost || blinkOn(2, f.now)) {
    g.ink(fam === 'viper' ? th.caution : th.symHi, 1.2, 0.34);
    if (fam !== 'jf17') strobeMark(f, fam, x, plot);
    g.ink(th.symHi, 1.2, 0.34);
    g.line(x, plot.y + 2.8 * u, x, plot.y + plot.h);
    g.font(2.6, 700);
    const lx = x > plot.x + plot.w - 8 * u ? x - 1.4 * u : x + 1.4 * u;
    g.text(fam === 'hornet' ? 'AOJ' : 'HOJ', lx, plot.y + 5 * u, lx < x ? 'right' : 'left');
  }
  hit(f, x, plot.y + 1.4 * u, jl.targetId, 'stt');
}

// ------------------------------------------------------------------ datalink (docs/research/ecm-datalink-iff.md §2)

/**
 * Datalink entries own radar does not track. Drawn, never registered for picking.
 *  - Hornet (ED guide pp. 200–210): HAFU with only the bottom (datalink) half; PPLI members as the basic PPLI circle.
 *    In RWS only donor HAFUs correlated to a radar return show.
 *  - Viper (ED guide pp. 452–475; colours community): PPLI members blue (trainer: every member counts as own flight),
 *    donor tracks green, AWACS surveillance tracks a small open diamond (shape not verified), red when hostile.
 *  - JF-17 (Chuck's guide, community): green friendly, red unknown or hostile; circle friendly, triangle air contact;
 *    a box around a symbol own radar does not see.
 */
function drawMfdDatalink(f: FrameCtx, fam: MfdFamily, gAz: number, map: MapFn, color: boolean): void {
  const { g, th, u, pic } = f;
  for (const d of dlOnly(pic)) {
    if (d.range > pic.rangeScale || Math.abs(d.az) > gAz) continue;
    if (fam === 'hornet' && pic.mode === 'rws' && !d.correlated) continue;
    const p = map(d.az, d.range), a = dlAlpha(d.age);
    if (fam === 'hornet') {
      const r = 2.2 * u;
      if (d.source === 'ppli') {
        g.ink(color ? th.ok : th.sym, 0.8, 0.26, a);
        g.circle(p.x, p.y, 1.5 * u);
        stick(g, p.x, p.y, d.relHeading, stickLen(f, d.speed) * 0.8, 1.5 * u);
      } else {
        g.ink(color ? sovColor(f, d.sovereignty) : th.sym, 0.8, 0.26, a);
        hafuBottom(g, p.x, p.y, r, d.sovereignty);
        stick(g, p.x, p.y, d.relHeading, stickLen(f, d.speed), r * 1.2);
      }
    } else if (fam === 'viper') {
      const hostile = d.sovereignty === 'hostile';
      const col = !color ? th.sym : hostile ? th.hostile : d.source === 'ppli' ? th.datalink : d.source === 'donor' ? th.ok : th.missile;
      g.ink(col, 0.8, 0.26, a);
      if (d.source === 'awacs') diamond(g, p.x, p.y, 1.3 * u);
      else g.circle(p.x, p.y, 1.2 * u);
      stick(g, p.x, p.y, d.relHeading, stickLen(f, d.speed) * 0.7, 1.3 * u);
    } else {
      const friend = d.source === 'ppli' || d.sovereignty === 'friendly';
      g.ink(!color ? th.sym : friend ? th.ok : th.hostile, 0.8, 0.26, a);
      if (friend) g.circle(p.x, p.y, 1.2 * u);
      else triUp(g, p.x, p.y - 0.8 * u, 1.6 * u, false);
      if (!d.correlated) g.rect(p.x - 2.2 * u, p.y - 2.2 * u, 4.4 * u, 4.4 * u, false);
      stick(g, p.x, p.y, d.relHeading, stickLen(f, d.speed) * 0.7, 1.4 * u);
    }
  }
  g.reset();
}

function weight(t: PicTrack): number {
  return t.locked ? 4 : t.designation === 'primary' ? 3 : t.designation === 'secondary' ? 2 : t.firm ? 1 : 0;
}

// ------------------------------------------------------------------ OSB legends

export interface HornetLegend extends LegendOpts { pb: Pb; text: string }

/**
 * The Hornet radar page's legends by pushbutton (ED F/A-18C guide figs. 82, 83 and the TWS figure, pp. 162-174).
 * `faint` = printed as in DCS but not modelled here. In STT DCS prints the way back (RWS) at PB5; the trainer prints STT.
 */
export function hornetLegends(pic: RadarPicture): HornetLegend[] {
  const tws = pic.mode === 'tws', stt = pic.mode === 'stt';
  const off = (pb: Pb, text: string, o: LegendOpts = {}): HornetLegend => ({ pb, text, faint: true, ...o });
  return [
    { pb: 5, text: pic.modeLabel || pic.mode.toUpperCase(), horizontal: true },
    { pb: 6, text: `${pic.scan.bars}B ${pic.scan.bar + 1}` },
    ...(stt ? [] : [{ pb: 19 as Pb, text: `${Math.round(pic.scan.azHalf * 2 * R2D)}°` }]),
    off(1, 'INTL', { horizontal: true }),
    ...(stt ? [] : [off(7, 'SIL')]),
    off(8, tws ? 'HITS' : 'ERASE'),
    ...(tws ? [off(9, 'RAID'), off(13, 'MAN', { boxed: true, horizontal: true })] : stt ? [] : [off(13, 'SET')]),
    off(14, 'RSET'),
    off(15, 'NCTR', { boxed: true }),
    off(16, 'DATA'),
    ...(tws ? [] : [off(17, 'CHAN')]),
    off(20, tws ? 'EXP' : 'MODE'),
  ];
}

function drawHornetLegends(f: FrameCtx): void {
  const { g, th, u, pic, S } = f;
  g.ctx.save();
  g.ctx.translate(f.ox, f.oy);
  drawHornetOsbTicks(g, th, S);
  for (const l of hornetLegends(pic)) if (!l.faint || S >= FULL_LEGENDS_PX) drawHornetLegend(g, th, S, l.pb, l.text, { size: 2.6, ...l });
  // TDC priority diamond with a dot, the range number under it, and the range arrows at PB11 / 12 (none in STT).
  const x = 93.6 * u;
  g.ink(th.sym, 0.7, 0.24);
  diamond(g, x, 8 * u, 1.4 * u);
  g.circle(x, 8 * u, 0.3 * u, true);
  g.font(3, 700);
  g.text(fmtScale(pic.rangeScale, f.units), x, 13.4 * u, 'center');
  if (pic.mode !== 'stt') {
    for (const [pb, d] of [[11, -1], [12, 1]] as const) {
      const y = hornetOsbAnchor(pb, S).y, h = 2 * u, a = 0.9 * u;
      g.segs([x, y - h, x, y + h, x, y + d * h, x - a, y + d * (h - a), x, y + d * h, x + a, y + d * (h - a)]);
    }
  }
  g.ctx.restore();
  g.reset();
}

function osbLayout(f: FrameCtx, fam: Exclude<MfdFamily, 'hornet'>): { top: Osb[]; left: Osb[]; right: Osb[]; bottom: Osb[]; rangeSide: 'left' | 'right' } {
  const { pic } = f;
  const mode = pic.modeLabel || pic.mode.toUpperCase();
  const bars = `${pic.scan.bars}B`;
  const e: Osb = { label: '' };
  if (fam === 'viper') {
    return {
      top: [{ label: 'CRM' }, { label: mode }, { label: 'NORM', off: true }, { label: 'OVRD', off: true }, { label: 'CNTL', off: true }],
      left: [e, e, { label: viperAzLegend(pic.scan.azHalf) }, { label: bars }, e],
      right: [e, e, e, e, e],
      bottom: [{ label: 'SWAP', off: true }, { label: 'FCR', boxed: true, off: true }, { label: 'TEST', off: true }, { label: 'SMS', off: true }, { label: 'DCLT', off: true }],
      rangeSide: 'left',
    };
  }
  return {
    top: [{ label: mode }, { label: 'STBY', crossed: true, off: true }, e, { label: 'IFF', off: true }, { label: 'CNTL', off: true }],
    left: [e, e, { label: `±${Math.round((pic.scan.azHalf * 180) / Math.PI)}` }, { label: bars }, e],
    right: [e, e, e, e, e],
    bottom: [{ label: 'HSD', off: true }, { label: 'SMS', off: true }, { label: 'RDR', boxed: true, off: true }, e, { label: 'DCLT', off: true }],
    rangeSide: 'right',
  };
}

function drawOsbs(f: FrameCtx, fam: MfdFamily): void {
  if (fam === 'hornet') { drawHornetLegends(f); return; }
  const { g, th, u, pic } = f;
  const full = f.S >= FULL_LEGENDS_PX;
  const L = osbLayout(f, fam);
  const ink = mfdInk(f);
  // Button stubs on the glass edge (where the physical push-buttons sit).
  g.ink(th.screenLine, 0, 0.3, 1);
  for (const p of OSB_POS) {
    g.rect(X(f, p) - 1.6 * u, Y(f, 0), 3.2 * u, 0.9 * u, true);
    g.rect(X(f, p) - 1.6 * u, Y(f, 100) - 0.9 * u, 3.2 * u, 0.9 * u, true);
    g.rect(X(f, 0), Y(f, p) - 1.6 * u, 0.9 * u, 3.2 * u, true);
    g.rect(X(f, 100) - 0.9 * u, Y(f, p) - 1.6 * u, 0.9 * u, 3.2 * u, true);
  }
  g.ink(ink.text, 0.6, 0.22);
  g.font(2.7);
  const put = (o: Osb, x: number, y: number, align: 'left' | 'center' | 'right') => {
    if (!o.label || (o.off && !full)) return;
    if (o.boxed && fam === 'viper') {
      // The page shown is a white plate with dark letters on the Viper.
      const w = g.measure(o.label) + 1.2 * u, h = (parseFloat(g.ctx.font) || 9) * 1.25;
      g.rect(x - w / 2, y - h / 2, w, h, true);
      g.ink(th.screen, 0, 0.22);
      g.text(o.label, x, y, 'center');
      g.ink(ink.text, 0.6, 0.22);
      return;
    }
    g.boxText(o.label, x, y, align, 0.5, !!o.boxed);
    if (o.crossed) { const w = g.measure(o.label); const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2; g.line(x0 - 0.3 * u, y + 0.9 * u, x0 + w + 0.3 * u, y - 0.9 * u); }
  };
  L.top.forEach((o, i) => put(o, X(f, OSB_POS[i]), Y(f, 4.2), 'center'));
  L.bottom.forEach((o, i) => put(o, X(f, OSB_POS[i]), Y(f, 95.8), 'center'));
  L.left.forEach((o, i) => put(o, X(f, full ? 2.4 : 1), Y(f, OSB_POS[i]), 'left'));
  L.right.forEach((o, i) => put(o, X(f, 97.6), Y(f, OSB_POS[i]), 'right'));
  // Range scale with up/down arrows.
  const x = L.rangeSide === 'left' ? X(f, 4.6) : X(f, 95.4);
  g.ink(ink.text, 0.7, 0.24);
  triUp(g, x, Y(f, 18.6), 1.8 * u, false);
  g.poly([x, Y(f, 36.6), x + 1.1 * u, Y(f, 34.4), x - 1.1 * u, Y(f, 34.4)], true, false);
  g.font(3, 700);
  g.text(fmtScale(pic.rangeScale, f.units), x, Y(f, 27.5), 'center');
  if (fam === 'jf17') {
    // SOI asterisk.
    g.ink(th.sym, 0.7, 0.26);
    const ax = X(f, 94), ay = Y(f, 9.5), r = 1.3 * u;
    g.segs([ax - r, ay, ax + r, ay, ax - r * 0.6, ay - r * 0.8, ax + r * 0.6, ay + r * 0.8, ax - r * 0.6, ay + r * 0.8, ax + r * 0.6, ay - r * 0.8]);
  }
}

// ------------------------------------------------------------------ scales, scan limits, beam

function drawScales(f: FrameCtx, fam: MfdFamily, plot: Rect, map: (az: number, r: number) => { x: number; y: number }): void {
  const { g, th, u, pic } = f;
  const x0 = plot.x, x1 = plot.x + plot.w, y0 = plot.y, y1 = plot.y + plot.h;
  const azL = pic.scan.azCenter - pic.scan.azHalf, azR = pic.scan.azCenter + pic.scan.azHalf;
  const pl = map(azL, 0).x, pr = map(azR, 0).x;
  const bx = map(pic.scan.beamAz, 0).x;
  const elY = (el: number) => y1 - plot.h * (0.5 + Math.max(-60, Math.min(60, el * R2D)) / 120);
  if (fam === 'hornet') {
    // Frame with the "dugout" strip along the top (where angle-only targets go), range ticks at 1/4, 1/2, 3/4,
    // scan-width brackets top and bottom, B-sweep line.
    g.ink(th.sym, 0.4, 0.2, 0.75);
    g.rect(x0, y0, x1 - x0, y1 - y0);
    g.line(x0, y0 + 2.9 * u, x1, y0 + 2.9 * u);
    g.ink(th.sym, 0.5, 0.22, 0.9);
    const s: number[] = [];
    for (let k = 1; k < 4; k++) { const y = y1 - (plot.h * k) / 4; s.push(x1, y, x1 - 1.4 * u, y); s.push(x0, y, x0 + 0.8 * u, y); }
    s.push(pl, y0 + 2.9 * u, pl, y0 + 4.5 * u, pr, y0 + 2.9 * u, pr, y0 + 4.5 * u, pl, y1, pl, y1 - 1.6 * u, pr, y1, pr, y1 - 1.6 * u);
    g.segs(s);
    g.ink(th.sym, 0.4, 0.2, 0.42);
    g.line(bx, y0 + 2.9 * u, bx, y1);
    // Horizon line and velocity vector (centre overlay).
    const cx = x0 + plot.w / 2, cy = y0 + plot.h * 0.52;
    g.ink(th.sym, 0.5, 0.22, 0.7);
    g.segs([cx - 7 * u, cy + u, cx - 7 * u, cy, cx - 7 * u, cy, cx - 2 * u, cy, cx + 2 * u, cy, cx + 7 * u, cy, cx + 7 * u, cy, cx + 7 * u, cy + u]);
    g.circle(cx, cy, 0.8 * u);
    g.segs([cx - 1.8 * u, cy, cx - 0.8 * u, cy, cx + 0.8 * u, cy, cx + 1.8 * u, cy, cx, cy - 0.8 * u, cx, cy - 1.8 * u]);
    // Elevation caret, left edge.
    g.ink(th.sym, 1, 0.3);
    caretRight(g, x0 - 0.4 * u, elY(pic.scan.beamEl), 1.4 * u);
    return;
  }
  // Viper / JF-17: two scan-limit lines, azimuth 'T' at the bottom, elevation 'sideways T' at the left.
  const ink = mfdInk(f);
  g.ink(ink.scale, 0.5, 0.22, 0.75);
  g.segs([pl, y0 + 1 * u, pl, y1, pr, y0 + 1 * u, pr, y1]);
  const ay = y1 + 2.4 * u, ex = x0 - 2.4 * u;
  g.ink(ink.scale, 0.5, 0.22, 0.9);
  const s: number[] = [map(-60 * D2R, 0).x, ay, map(60 * D2R, 0).x, ay, ex, elY(60 * D2R), ex, elY(-60 * D2R)];
  for (let d = -60; d <= 60; d += 10) {
    const x = map(d * D2R, 0).x, y = elY(d * D2R);
    const tl = d === 0 ? 1.8 : d % 30 === 0 ? 1 : 0.6;
    s.push(x, ay, x, ay - tl * u);
    s.push(ex, y, ex + tl * u, y);
  }
  g.segs(s);
  g.ink(ink.scale, 1, 0.34);
  g.line(bx, ay + 0.2 * u, bx, ay - 2.2 * u);
  g.line(ex - 0.2 * u, elY(pic.scan.beamEl), ex + 2.2 * u, elY(pic.scan.beamEl));
}

// ------------------------------------------------------------------ track symbols

/** How far under a Viper / JF-17 track its altitude goes: below the symbol, and below the nose line of a hot target. */
function altDrop(f: FrameCtx, t: PicTrack): number {
  const nose = t.firm ? Math.max(0, -Math.cos(t.relHeading)) * (f.u + stickLen(f, t.speed) * 0.8) : 0;
  return Math.max(3.4 * f.u, nose + 2 * f.u);
}

type Sov = 'friendly' | 'hostile' | 'unknown';

/**
 * Hornet HAFU top half (own-sensor ID): friendly from own IFF; hostile needs two factors, no IFF reply AND a hostile
 * datalink ID (ED Hornet guide p. 208), or the page's `nonFriendly: 'hostile'` override; unknown otherwise.
 */
export function hafuTop(f: Pick<FrameCtx, 'opts'>, t: Pick<PicTrack, 'friendly' | 'iff' | 'dl'>): Sov {
  if (t.friendly) return 'friendly';
  if (f.opts.nonFriendly === 'hostile') return 'hostile';
  return t.iff?.reply === 'no-reply' && t.dl === 'hostile' ? 'hostile' : 'unknown';
}

/** HAFU colours on the colour skin: green friendly, yellow unknown, red hostile. */
function sovColor(f: FrameCtx, k: Sov): string {
  return k === 'friendly' ? f.th.ok : k === 'hostile' ? f.th.hostile : f.th.caution;
}

function hafuColor(f: FrameCtx, t: PicTrack, color: boolean): string {
  const th = f.th;
  if (!color) return t.designation || t.locked ? th.symHi : th.sym;
  const k = hafuTop(f, t);
  if (k === 'friendly') return th.ok;
  return k === 'hostile' ? th.hostile : th.symHi;
}

/** HAFU bottom half (datalink ID), drawn from y downward: hemisphere friendly, bracket unknown, caret hostile. */
function hafuBottom(g: FrameCtx['g'], x: number, y: number, r: number, k: Sov): void {
  if (k === 'friendly') g.arc(x, y, r, 0, Math.PI);
  else if (k === 'hostile') g.poly([x - r, y, x, y + r * 1.3, x + r, y], false);
  else g.poly([x - r, y, x - r, y + r, x + r, y + r, x + r, y], false);
}

/** Hornet HAFU: top half = own-sensor ID (hemisphere friendly, bracket unknown, caret hostile), bottom half = datalink ID. */
function drawHafu(f: FrameCtx, t: PicTrack, x: number, y: number, rank: number, color: boolean): void {
  const { g, u } = f;
  const r = 2.2 * u;
  const col = hafuColor(f, t, color);
  const strong = !!t.designation || t.locked;
  if (!t.firm && !strong && !t.friendly) {
    // Tentative trackfile (one hit, no velocity yet): still a raw hit on the Hornet.
    f.g.ink(f.th.sym, 0.8, 0.22, 0.85);
    brick(g, x, y, 2.6 * u, 1.3 * u, true);
    return;
  }
  const top = hafuTop(f, t);
  if (t.dl) {
    g.ink(color ? sovColor(f, t.dl) : col, strong ? 1.2 : 0.9, strong ? 0.34 : 0.26, t.firm ? 1 : 0.7);
    hafuBottom(g, x, y, r, t.dl);
  }
  g.ink(col, strong ? 1.2 : 0.9, strong ? 0.34 : 0.26, t.firm ? 1 : 0.7);
  if (top === 'friendly') g.arc(x, y, r, Math.PI, Math.PI * 2);
  else if (top === 'hostile') g.poly([x - r, y, x, y - r * 1.3, x + r, y], false);
  else g.poly([x - r, y, x - r, y - r, x + r, y - r, x + r, y], false);
  // Aspect stem from the symbol.
  if (t.firm) stick(g, x, y - r * 0.5, t.relHeading, stickLen(f, t.speed), r);
  const cy = y - r * 0.45;
  if (t.designation === 'primary' || t.locked) {
    star(g, x, cy, r * 0.62, true);
    // L&S data: Mach left, altitude right.
    g.font(2.3);
    g.text(mach(t.speed, t.alt).toFixed(1), x - r - 1 * u, cy, 'right');
    g.text(fmtAltK(t.alt, f.units), x + r + 1 * u, cy, 'left');
  } else if (t.designation === 'secondary' && t.designationIndex === 1) {
    diamond(g, x, cy, r * 0.55, true);
    g.font(2.1);
    g.text(fmtAltK(t.alt, f.units), x + r + 1 * u, cy, 'left');
  } else if (!t.friendly && rank > 0) {
    g.font(2.1, 700);
    g.text(String(rank), x, cy + 0.1 * u);
    if (t.designation === 'secondary') {
      g.font(1.9);
      g.text(`D${t.designationIndex + 1}`, x + r + 0.8 * u, cy, 'left');
    }
  }
  if (t.locked && f.pic.mode === 'stt') g.circle(x, cy, r * 1.7);
}

/** How long the Viper IFF reply shows (ED Viper guide p. 434: 2 s), and when it starts to fade. */
export const VIPER_IFF_SHOW_S = 2;
const VIPER_IFF_FADE_S = 1.4;

/** Opacity of the Viper IFF reply mark at `age` seconds: steady, then fading out by 2 s; 0 after. */
export function viperIffAlpha(age: number): number {
  if (!(age >= 0) || age > VIPER_IFF_SHOW_S) return 0;
  if (age <= VIPER_IFF_FADE_S) return 1;
  return Math.max(0.15, (VIPER_IFF_SHOW_S - age) / (VIPER_IFF_SHOW_S - VIPER_IFF_FADE_S));
}

/**
 * Viper Mode 4 reply (ED Viper guide pp. 433–435): a green circle with "4", offset up-left of the return. It is not
 * written into the track file, so the track symbol itself does not change. No mark for no reply.
 */
function viperIffMark(f: FrameCtx, x: number, y: number, age: number, alpha = 1): void {
  const a = viperIffAlpha(age) * alpha;
  if (a <= 0) return;
  const { g, th, u } = f;
  const cx = x - 2.9 * u, cy = y - 2.7 * u;
  g.ink(th.ok, 0.9, 0.24, a);
  g.circle(cx, cy, 1.5 * u);
  g.font(2.1, 700);
  g.text('4', cx, cy + 0.1 * u);
}

/** Viper: search square / 'tank' track rotated to the target's track, bug circle, AMRAAM tail and X. */
function drawViperTrack(f: FrameCtx, t: PicTrack, x: number, y: number, color: boolean, labels: ContactLabel[]): void {
  const { g, th, u } = f;
  // The IFF answer is not part of the track file (sovereignty colours come from the datalink): see viperIffMark.
  // With the ROE factors off the jet uses the sovereignty the datalink sends (ED Viper guide pp. 310–311).
  const strong = !!t.designation || t.locked, ink = mfdInk(f);
  // Yellow is a track the radar made by itself; a track you picked (the trainer's system track or bug) is white.
  const col = color && (f.opts.nonFriendly === 'hostile' || t.dl === 'hostile') ? th.hostile : strong ? ink.picked : t.firm ? ink.track : ink.search;
  if (t.iff?.reply === 'friend') viperIffMark(f, x, y, t.iff.age);
  g.ink(col, strong ? 1.2 : 0.9, 0.26, t.firm ? 1 : 0.75);
  if (t.firm) {
    const a = t.relHeading, s = 1.05 * u;
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = (px: number, py: number) => [x + px * ca - py * sa, y + px * sa + py * ca];
    g.poly([...P(-s, -s), ...P(s, -s), ...P(s, s), ...P(-s, s)], true, true);
    stick(g, x, y, a, stickLen(f, t.speed) * 0.8, s);
  } else {
    g.rect(x - 0.9 * u, y - 0.9 * u, 1.8 * u, 1.8 * u, false);
  }
  labels.push({ text: fmtAltK(t.alt, f.units), x, y: y + altDrop(f, t), cy: y, prio: labelPrio(t), color: col });
  if (t.designation === 'primary' || t.locked) {
    g.ink(ink.mark, 1.2, 0.32);
    g.circle(x, y, 2.6 * u);
  } else if (t.designation === 'secondary') {
    g.ink(ink.picked, 1, 0.28).dash([0.8, 0.7]);
    g.circle(x, y, 2.4 * u);
    g.dash(null);
    g.font(2, 700);
    g.text(String(t.designationIndex + 1), x + 2.6 * u, y - 2.2 * u, 'left');
  }
  // AMRAAM symbology: tail at launch (flashes once the seeker is active), X over the target in the last 8 s.
  if (t.missiles.length) {
    const m = t.missiles.reduce((a, b) => ((a.timeToImpact ?? 1e9) < (b.timeToImpact ?? 1e9) ? a : b));
    const act = missilePhase(m) === 'active';
    if (!act || blinkOn(2, f.now)) {
      g.ink(ink.picked, 1, 0.26);
      const a = t.relHeading + Math.PI, sx = Math.sin(a), sy = -Math.cos(a);
      const px = -sy, py = sx;
      const c0 = 1.6 * u, c1 = 4 * u, hw = 0.55 * u;
      g.poly([x + sx * c0 + px * hw, y + sy * c0 + py * hw, x + sx * c1 + px * hw, y + sy * c1 + py * hw,
        x + sx * c1 - px * hw, y + sy * c1 - py * hw, x + sx * c0 - px * hw, y + sy * c0 - py * hw], true, false);
    }
    if (m.timeToImpact != null && m.timeToImpact <= 8) {
      g.ink(ink.mark, 1.2, 0.32);
      xMark(g, x, y, 2 * u);
    }
  }
}

/**
 * JF-17 IFF colour (Chuck's JF-17 guide, community): green = friendly reply, red = no valid reply, plain when not
 * interrogated. Needs the colour display; a missing reply does not prove hostile.
 */
export function jfIffColor(f: FrameCtx, t: Pick<PicTrack, 'friendly' | 'iff'>, color: boolean): string {
  if (!color) return f.th.sym;
  if (t.friendly) return f.th.ok;
  if (t.iff?.reply === 'no-reply') return f.th.warning;
  return f.th.sym;
}

/** JF-17: small track symbol with heading vector and altitude beneath; HPT gets a circle. */
function drawJfTrack(f: FrameCtx, t: PicTrack, x: number, y: number, color: boolean, labels: ContactLabel[]): void {
  const { g, th, u } = f;
  const col = jfIffColor(f, t, color);
  g.ink(col, t.designation ? 1.2 : 0.9, 0.26, t.firm ? 1 : 0.75);
  if (t.firm) g.rect(x - 0.9 * u, y - 0.9 * u, 1.8 * u, 1.8 * u, true);
  else g.rect(x - 0.9 * u, y - 0.9 * u, 1.8 * u, 1.8 * u, false);
  // Trainer aid: the base symbology is green too, so a thin ring in the IFF colour makes the answer readable.
  if (color && (t.friendly || t.iff?.reply === 'no-reply')) g.circle(x, y, 1.9 * u);
  if (t.firm) stick(g, x, y, t.relHeading, stickLen(f, t.speed) * 0.8, 1 * u);
  labels.push({ text: fmtAltK(t.alt, f.units), x, y: y + altDrop(f, t), cy: y, prio: labelPrio(t), color: col });
  if (t.designation === 'primary' || t.locked) {
    g.ink(th.symHi, 1.2, 0.32);
    g.circle(x, y, 2.6 * u);
  } else if (t.designation === 'secondary') {
    g.ink(th.sym, 0.9, 0.26);
    g.font(2, 700);
    g.text('2', x + 2.2 * u, y - 1.8 * u, 'left');
  }
  if (t.missiles.length) {
    g.ink(th.sym, 0.7, 0.26);
    g.font(2);
    g.text(secs(t.missiles[0].timeToActive ?? t.missiles[0].timeToImpact), x - 2.2 * u, y - 1.8 * u, 'right');
  }
}

// ------------------------------------------------------------------ DLZ

function drawMfdDlz(f: FrameCtx, fam: MfdFamily, m: DlzMarks, closure: number | null): void {
  const { g, th, u, pic } = f;
  const d = pic.dlz;
  if (!d) return;
  const ink = mfdInk(f);
  const yMax = rangeY(m, d.rmax), yMin = rangeY(m, d.rmin);
  const tick = (r: number, w: number) => { const y = rangeY(m, r); g.line(m.x - w * u, y, m.x + w * u, y); };
  g.ink(ink.text, 0.9, 0.28);
  if (fam === 'hornet') {
    g.line(m.x, yMax, m.x, yMin);
    g.lw(0.34);
    tick(d.rmax, 1.4);
    g.lw(0.6);
    tick(d.rne, 1.2);
    g.lw(0.34);
    tick(d.rmin, 1.4);
  } else if (fam === 'viper') {
    const rpi = d.rpi ?? d.rmax, rtr = d.rtr ?? d.rne;
    g.line(m.x, rangeY(m, rpi), m.x, yMin);
    triUp(g, m.x, rangeY(m, rpi) - 0.2 * u, 1.6 * u, false);
    const yt = rangeY(m, rtr);
    g.rect(m.x - 0.9 * u, yt, 1.8 * u, yMin - yt, false);
    tick(d.rmin, 1.4);
  } else {
    g.line(m.x, yMax, m.x, yMin);
    tick(d.rmax, 1.2);
    tick(d.rmin, 1.2);
    const yne = rangeY(m, d.rne);
    g.ink(th.ok, 1, 0.3);
    g.rect(m.x - 0.7 * u, yne, 1.4 * u, yMin - yne, true);
  }
  // Target range caret with closure.
  const yr = rangeY(m, d.targetRange);
  g.ink(pic.shootCue ? ink.mark : ink.text, 1.1, 0.32);
  caretRight(g, m.x - 1.6 * u, yr, 1.3 * u);
  if (closure != null) {
    g.font(2.1);
    g.text(String(Math.round(speedVal(closure, f.units))), m.x - 3.3 * u, yr, 'right');
  }
}

// ------------------------------------------------------------------ texts

function drawTexts(f: FrameCtx, fam: MfdFamily, plot: Rect, prim: PicTrack | null): void {
  const { g, th, u, pic, units } = f;
  const cx = plot.x + plot.w / 2;
  const yTopLine = Y(f, 9.2), yBot = Y(f, 90.6);

  // SHOOT cue: Hornet steady inside RMAX, flashing inside RNE.
  if (fam !== 'viper' && pic.shootCue && pic.cueLabel) {
    const d = pic.dlz;
    const flash = fam === 'hornet' && d != null && d.targetRange <= d.rne;
    const on = !flash || blinkOn(2.5, f.now, 0.6);
    if (on) {
      g.ink(th.symHi, 1.3, 0.3);
      g.font(3.4, 700);
      g.text(pic.cueLabel, cx, Y(f, fam === 'hornet' ? 18.2 : 15.2));
    }
  }
  if (pic.stt?.lost) {
    g.ink(th.caution, 1, 0.3);
    g.font(2.8, 700);
    g.text('MEM', cx, Y(f, fam === 'hornet' ? 22 : 19));
  }

  const ink = mfdInk(f);
  g.ink(ink.text, 0.6, 0.3);
  g.font(2.6);
  if (fam === 'hornet') {
    g.text('OPR', X(f, 14), yTopLine, 'left');
    if (pic.weapon) g.text(hornetWeapon(pic.weapon.id, pic.weapon.count, pic.weapon.name), X(f, 84), yTopLine, 'right');
    g.text(`M${mach(pic.ownSpeed, pic.ownAlt).toFixed(2)}`, X(f, 14), yBot, 'left');
    g.text(fmtAltK(pic.ownAlt, units) + (units === 'metric' ? 'KM' : 'K'), X(f, 84), yBot, 'right');
    // HUD-style counter for the L&S missile: 'xx ACT' then 'xx TTG'.
    const ms = missilesAt(pic, prim?.targetId ?? pic.stt?.targetId ?? null);
    if (ms.length) {
      const m = ms[0];
      const act = missilePhase(m) !== 'toActive';
      g.ink(th.sym, 1, 0.3);
      g.font(3, 700);
      g.text(act ? `${secs(m.timeToImpact)} TTG` : `${secs(m.timeToActive)} ACT`, cx, yBot);
    }
  } else if (fam === 'viper') {
    if (prim) {
      const asp = aspectTens(prim.aspectDeg, aspectSide(prim.az, prim.relHeading));
      const trk = f.ownHeading != null ? String(Math.round(((f.ownHeading + prim.relHeading) * R2D + 720) % 360)).padStart(3, '0') : '';
      g.text(`${asp}  ${trk ? trk + '  ' : ''}${Math.round(speedVal(prim.speed, units))}  ${fmtClosure(prim.closure, units)}`, cx, yTopLine);
    }
    if (pic.weapon) g.text(viperWeapon(pic.weapon.id, pic.weapon.count), X(f, 14), yBot, 'left');
    // A / T for the missile of interest, under the DLZ scale.
    const moi = missileOfInterest(pic);
    if (moi) {
      const act = missilePhase(moi) !== 'toActive';
      g.ink(ink.text, 1, 0.3);
      g.font(2.6, 700);
      g.text(act ? `T ${secs(moi.timeToImpact)}` : `A ${secs(moi.timeToActive)}`, X(f, 84), yBot, 'right');
    }
  } else {
    // JF-17: HPT data block bottom right, TOA counter bottom left.
    if (prim) {
      const asp = aspectTens(prim.aspectDeg, aspectSide(prim.az, prim.relHeading));
      const blk = `${fmtRangeShort(prim.range, units)}${rangeUnit(units).toUpperCase()}  ${fmtClosure(prim.closure, units)}${units === 'metric' ? 'KMH' : 'KTS'}  ${asp}`;
      g.font(2.4);
      g.text(blk, X(f, 84), yBot, 'right');
    }
    const ms = missilesAt(pic, prim?.targetId ?? pic.stt?.targetId ?? null);
    const m = ms[0] ?? null;
    if (m) {
      const act = missilePhase(m) !== 'toActive';
      g.ink(th.sym, 1, 0.3);
      g.font(2.8, 700);
      // On a small screen the bottom legends are gone: use their row, so the counter never meets the HPT block.
      g.text(act ? `TTI ${secs(m.timeToImpact)}` : `TOA ${secs(m.timeToActive)}`, X(f, 14), f.S < FULL_LEGENDS_PX ? Y(f, 95.8) : yBot, 'left');
    } else if (pic.weapon) {
      g.font(2.5);
      g.text(`${pic.weapon.name} ${pic.weapon.count}`, X(f, 14), yBot, 'left');
    }
  }
}
