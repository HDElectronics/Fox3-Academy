/**
 * [OWNER: displays] FC3 Su-27 / Su-33 / J-11A / MiG-29 ИЛС BVR radar picture (stylised on black glass),
 * per docs/research/ru-fc3.md:
 *  - left: vertical range scale with the scale value on top; in the zone, three thick inward ticks
 *    Rmax / Rtr (our Rne) / Rmin and an arrow at the current range (closure beside it);
 *  - top: own speed, heading scale (tens of degrees) with its index, own altitude;
 *  - centre: azimuth x range picture, contacts as rows of dots (IFF friendly = second row), radar
 *    cursor = a flat box (MiG-29 strobe 8° wide) that snaps onto the designated track (ED Su-27 manual figs. 48 and
 *    50, Su-33 figs. 56 and 58, MiG-29 figs. 38 and 39);
 *    STT target = circle (Su) or diamond (MiG), aspect line, flashing at 2 Hz after launch;
 *    MiG-29S СНП2: primary diamond, secondary cross, Ц1 / Ц2 at the bottom;
 *  - right: fixed ±60° elevation scale with the scan's elevation-coverage bracket;
 *  - bottom: azimuth-coverage bar where the scan looks, the cursor range under it, mode label 'СНП ДВБ' lower left, weapon
 *    '27ЭР' lower right, ПР when launch is authorised.
 * Datalink: AWACS tracks own radar does not see are open triangles (ED Su-27 manual pp. 57–58 put them on the
 * HDD top-down view; the trainer draws them on this picture). Not pickable.
 * The missile counter at the bottom is a trainer addition (ED documents no TTI on the ИЛС). Own speed is the sim's true
 * airspeed, as everywhere in the app (the jet shows indicated airspeed, marked И), and no hemisphere label (ППС, ЗПС,
 * АВТ) is drawn because the sim has no PRF.
 */
import { D2R, M_PER_FT, R2D, wrap2Pi } from '../../../sim/math';
import { AIRCRAFT } from '../../../data/aircraft';
import { blinkOn } from '../surface';
import { caretLeft, cross, diamond, missileIcon, stick, triUp } from '../glyphs';
import { bscopeToScreen, fmtScale, ruWeaponLabel, screenToBscope, secs, speedVal, type Rect } from '../geometry';
import {
  X, Y, brickAlpha, dlAlpha, dlOnly, hit, hitAlong, jamLock, missilePhase, missilesAt, primaryTrack, rangeY, rangedStt, stickLen, strobeAlpha,
  visibleCoast,
  type DlzMarks, type FrameCtx, type Mapping, type PicTrack,
} from './common';

export function drawRuHud(f: FrameCtx): Mapping {
  const { g, th, pic, u, units } = f;
  const mig = f.aircraft === 'mig29s';
  const plot: Rect = { x: X(f, 21), y: Y(f, 15), w: 60 * u, h: 64 * u };
  const gAz = pic.gimbalAz > 0 ? pic.gimbalAz : 60 * D2R;
  const map = (az: number, r: number) => bscopeToScreen(plot, gAz, pic.rangeScale, az, r);
  const y0 = plot.y, y1 = plot.y + plot.h;

  drawTopRow(f);

  // ---- range scale (left)
  const rx = X(f, 13);
  g.ink(th.sym, 0.9, 0.3);
  const rs: number[] = [rx, y0, rx, y1];
  for (let k = 0; k <= 4; k++) { const y = y1 - (plot.h * k) / 4; rs.push(rx - (k % 2 ? 0.8 : 1.4) * u, y, rx, y); }
  g.segs(rs);
  g.font(3.1);
  g.text(fmtScale(pic.rangeScale, units), rx, Y(f, 11.9), 'center');

  const dm: DlzMarks = { x: rx, side: 1, yBottom: y1, yTop: y0, rangeScale: pic.rangeScale };
  const prim = primaryTrack(pic);
  if (pic.dlz) {
    const d = pic.dlz;
    g.ink(th.sym, 1.1, 0.8);
    for (const r of [d.rmax, d.rne, d.rmin]) { const y = rangeY(dm, r); g.line(rx, y, rx + 2.4 * u, y); }
    const yr = rangeY(dm, d.targetRange);
    g.ink(th.symHi, 1.2, 0.34);
    caretLeft(g, rx + 3.4 * u, yr, 1.6 * u);
    g.line(rx + 3.4 * u, yr, rx + 5.4 * u, yr);
    const clo = prim?.closure ?? rangedStt(pic)?.closure ?? null;
    if (clo != null) {
      g.font(2.3);
      g.text(String(Math.round(speedVal(clo, units))), rx + 6 * u, yr, 'left');
    }
  }

  // ---- jam strobes: vertical strobe of randomly flashing marks at the jammer's azimuth (ED Su-27 manual p. 58)
  const jl = jamLock(pic);
  for (const s of pic.strobes) {
    if (Math.abs(s.az) > gAz || (jl && jl.targetId === s.targetId)) continue;
    const x = map(s.az, 0).x;
    g.ink(th.sym, 0.9, 0.24, strobeAlpha(s));
    flashingStrobe(f, x, y0, y1, s.key);
    hitAlong(f, x, y0, x, y1, s.targetId);
  }
  g.reset();

  // ---- contacts: rows of dots
  for (const b of pic.bricks) {
    if (b.range > pic.rangeScale || Math.abs(b.az) > gAz) continue;
    const p = map(b.az, b.range);
    g.ink(th.sym, 0.9, 0.2, brickAlpha(b));
    dots(f, p.x, p.y, !!b.friendly);
    hit(f, p.x, p.y, b.targetId, 'brick');
  }
  g.reset();
  // ---- datalink: AWACS tracks own radar does not see, as open triangles (ED Su-27 manual pp. 57–58: HDD top-down
  // view; the trainer draws them on this picture). Never pickable: lock them with own radar.
  for (const d of dlOnly(pic)) {
    if (d.correlated || d.range > pic.rangeScale || Math.abs(d.az) > gAz) continue;
    const p = map(d.az, d.range);
    g.ink(th.sym, 0.8, 0.26, dlAlpha(d.age));
    triUp(g, p.x, p.y - 1.1 * u, 2.2 * u, false);
  }
  g.reset();
  const ordered = [...pic.tracks].sort((a, b) => w(a) - w(b));
  for (const t of ordered) {
    if (t.range > pic.rangeScale * 1.001 || Math.abs(t.az) > gAz) continue;
    const p = map(t.az, t.range);
    hit(f, p.x, p.y, t.targetId, t.locked ? 'stt' : 'track');
    if (!visibleCoast(f, t)) continue;
    drawRuTrack(f, t, p.x, p.y, mig);
  }
  const stt = rangedStt(pic);
  if (stt && !pic.tracks.some(t => t.targetId === stt.targetId) && stt.range <= pic.rangeScale) {
    const p = map(stt.az, stt.range);
    const fired = missilesAt(pic, stt.targetId).length > 0;
    if ((!stt.lost && !fired) || blinkOn(2, f.now)) {
      g.ink(th.symHi, 1.2, 0.34);
      if (mig) diamond(g, p.x, p.y, 2.6 * u); else g.circle(p.x, p.y, 2.4 * u);
      dots(f, p.x, p.y, false);
    }
    hit(f, p.x, p.y, stt.targetId, 'stt');
  }
  // AOJ lock: a steady strobe line with the lock mark at its top. No range mark: in DCS the range is set by hand.
  if (jl && Math.abs(jl.az) <= gAz) {
    const x = map(jl.az, 0).x;
    if (!jl.lost || blinkOn(2, f.now)) {
      g.ink(th.symHi, 1.2, 0.34);
      g.line(x, y0 + 2.6 * u, x, y1);
      if (mig) diamond(g, x, y0, 2.6 * u); else g.circle(x, y0, 2.4 * u);
    }
    hit(f, x, y0, jl.targetId, 'stt');
  }

  // ---- radar cursor: a flat box (snaps onto the designated track). On the MiG-29 its width is the 8° strobe.
  if (pic.mode !== 'stt') {
    const snap = f.opts.manualCursor ? undefined : pic.tracks.find(t => t.designation === 'primary');
    const cp = snap ? map(snap.az, snap.range) : map(pic.cursor.az, Math.min(pic.cursor.range, pic.rangeScale));
    const hw = mig ? (plot.w * (4 * D2R)) / (2 * gAz) : 3.4 * u, hh = (mig ? 1.3 : 1.8) * u;
    g.ink(snap ? th.symHi : th.sym, 1.1, 0.36);
    g.poly([cp.x - hw, cp.y - hh, cp.x + hw, cp.y - hh, cp.x + hw, cp.y + hh, cp.x - hw, cp.y + hh], true);
  }

  // ---- elevation scale (right), ±60° fixed, with the scan elevation-coverage bracket
  const ex = X(f, 88);
  const elY = (el: number) => y1 - plot.h * (0.5 + Math.max(-60, Math.min(60, el * R2D)) / 120);
  g.ink(th.sym, 0.8, 0.28);
  g.segs([ex, y0, ex, y1,
    ex, y0, ex - 1.6 * u, y0, ex, y1, ex - 1.6 * u, y1, ex, elY(0), ex - 2 * u, elY(0),
    ex, elY(12 * D2R), ex + 1.2 * u, elY(12 * D2R), ex, elY(-12 * D2R), ex + 1.2 * u, elY(-12 * D2R)]);
  const spec = AIRCRAFT[pic.aircraftType];
  const halfCov = ((Math.max(1, pic.scan.bars) * (spec?.radar.barSpacingDeg ?? 2.5)) / 2) * D2R;
  const eT = elY(pic.scan.elCenter + halfCov), eB = elY(pic.scan.elCenter - halfCov), eb = ex + 1.9 * u;
  g.ink(th.sym, 1.1, 0.45);
  g.segs([ex, eT, eb, eT, eb, eT, eb, eB, eb, eB, ex, eB]);
  g.ink(th.sym, 0.8, 0.28);
  g.font(2.6);
  g.text('60', ex - 2.6 * u, y0 + 0.4 * u, 'right');
  // Target altitude (km) beside the scale, at the target's elevation.
  const tgt = prim ?? null;
  const tAlt = tgt?.alt ?? stt?.alt ?? null;
  const tRange = tgt?.range ?? stt?.range ?? null;
  if (tAlt != null && tRange != null) {
    const el = Math.atan2(tAlt - pic.ownAlt, Math.max(1, tRange));
    g.ink(th.symHi, 0.9, 0.3);
    g.font(2.6);
    g.text(units === 'metric' ? (tAlt / 1000).toFixed(1) : String(Math.round(tAlt / 0.3048 / 1000)), ex + 3.4 * u, elY(el), 'left');
  }

  // ---- azimuth-coverage bar (bottom): the part of the picture the scan covers, the set (cursor) range under it.
  // A lock covers nothing: neither shows in АТК.
  if (pic.mode !== 'stt') {
    const ay = Y(f, 82.4);
    const pl = map(pic.scan.azCenter - pic.scan.azHalf, 0).x, pr = map(pic.scan.azCenter + pic.scan.azHalf, 0).x;
    g.ink(th.sym, 1, 0.45);
    g.line(pl, ay, pr, ay);
    if (!pic.shootCue) {
      g.font(3.1);
      g.ink(th.sym, 0.7, 0.3);
      g.text(fmtScale(pic.cursor.range, units), (pl + pr) / 2, ay + 4 * u, 'center');
    }
  }

  // ---- labels
  // MiG-29S with two designated tracks is in СНП2 (TWS2).
  const snp2 = mig && pic.mode === 'tws' && pic.tracks.filter(t => t.designation).length >= 2;
  const modeTxt = snp2 ? 'СНП2' : ruModeLabel(pic.modeLabel, pic.mode);
  g.ink(th.sym, 0.7, 0.3);
  g.font(3.1);
  g.text(modeTxt, X(f, 4), Y(f, 92), 'left');
  g.font(2.7);
  g.text(mig ? 'РЛ' : 'ИЗЛ', X(f, 4), Y(f, 86.5), 'left');
  if (pic.weapon) {
    g.font(3.1);
    g.text(ruWeaponLabel(pic.weapon.id, pic.weapon.name), X(f, 97), Y(f, 92), 'right');
    g.font(2.5);
    g.text(String(pic.weapon.count), X(f, 97), Y(f, 86.5), 'right');
  }

  // АП ("ECM detected") at the right of the HUD while a jammer shows (ED Su-27 manual p. 58).
  if (pic.strobes.length || jl) {
    g.ink(th.symHi, 1.1, 0.3);
    g.font(3.1, 700);
    g.text('АП', X(f, 97), Y(f, 11.9), 'right');
  }

  // ПР (launch authorised); Ц1 / Ц2 in СНП2.
  const twoTgt = mig && pic.tracks.filter(t => t.designation).length >= 2;
  if (pic.shootCue) {
    g.ink(th.symHi, 1.4, 0.34);
    g.font(4.4, 700);
    g.text(pic.cueLabel || 'ПР', X(f, 51), Y(f, 90.4));
    if (twoTgt) {
      g.font(3);
      g.text('Ц1  Ц2', X(f, 51), Y(f, 95.8));
    }
  }
  // Missiles in flight (trainer addition): icon, 'А' seconds to active for ARH, seconds to impact.
  if (pic.missilesInFlight.length && !(pic.shootCue && twoTgt)) {
    const m = [...pic.missilesInFlight].sort((a, b) => (a.timeToImpact ?? 1e9) - (b.timeToImpact ?? 1e9))[0];
    const s = missilePhase(m) === 'toActive' ? `А${secs(m.timeToActive)}  ${secs(m.timeToImpact)}` : secs(m.timeToImpact);
    g.ink(th.sym, 0.9, 0.28);
    g.font(2.7);
    const tx = X(f, 53);
    missileIcon(g, tx - 5 * u, Y(f, 95.8), 3.2 * u);
    g.text(s + (pic.missilesInFlight.length > 1 ? `  ×${pic.missilesInFlight.length}` : ''), tx - 3 * u, Y(f, 95.8), 'left');
  }
  g.reset();
  return { toScreen: map, toRadar: (x, y) => screenToBscope(plot, gAz, pic.rangeScale, x, y) };
}

/** Own speed over the range scale, the heading scale with its index in the middle, own altitude at the right. */
function drawTopRow(f: FrameCtx): void {
  const { g, th, u, pic, units } = f;
  const y = Y(f, 4.8);
  g.ink(th.sym, 0.8, 0.28);
  g.font(3.1);
  g.text(String(Math.round(speedVal(pic.ownSpeed, units))), X(f, 13), y, 'center');
  g.text(String(Math.round(pic.ownAlt / (units === 'metric' ? 1 : M_PER_FT) / 10) * 10), X(f, 95), y, 'right');
  if (f.ownHeading == null) return;
  const hdg = wrap2Pi(f.ownHeading) * R2D, cx = X(f, 50), yl = Y(f, 8.8), perDeg = 1.4 * u, half = 12;
  const s: number[] = [cx - half * perDeg, yl, cx + half * perDeg, yl];
  g.font(2.6);
  for (let d = Math.ceil((hdg - half) / 5) * 5; d <= hdg + half; d += 5) {
    const x = cx + (d - hdg) * perDeg, ten = d % 10 === 0;
    s.push(x, yl, x, yl - (ten ? 1.6 : 1) * u);
    if (ten) g.text(String((((d / 10) % 36) + 36) % 36).padStart(2, '0'), x, y, 'center');
  }
  g.segs(s);
  g.poly([cx, yl + 0.3 * u, cx + 1.2 * u, yl + 2.2 * u, cx - 1.2 * u, yl + 2.2 * u], true);
}

function w(t: PicTrack): number {
  return t.locked ? 3 : t.designation === 'primary' ? 2 : t.designation ? 1 : 0;
}

/** 'СНП' -> 'СНП ДВБ' (BVR suffix for the search/track modes, as the FC3 HUD prints it). */
export function ruModeLabel(label: string, mode: string): string {
  const l = label || mode.toUpperCase();
  if ((mode === 'rws' || mode === 'tws' || mode === 'stt') && !/ДВБ/.test(l)) return `${l} ДВБ`;
  return l;
}

/**
 * Jam strobe: a column of target marks (dot rows) along the plot height, each flashing on and off at 4 Hz in a
 * pseudo-random pattern keyed on picture time, so a screenshot of the same picture is the same.
 */
function flashingStrobe(f: FrameCtx, x: number, y0: number, y1: number, key: string): void {
  const step = 3.4 * f.u;
  const tick = Math.floor(f.pic.t * 4);
  let seed = 0;
  for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) | 0;
  let i = 0;
  for (let y = y0 + step / 2; y < y1; y += step, i++) {
    if (hash01(seed, i, tick) < 0.45) continue;
    dots(f, x, y, false);
  }
}

/** Deterministic 0..1 from three integers. */
function hash01(a: number, b: number, c: number): number {
  let h = (a ^ Math.imul(b + 1, 0x9e3779b1) ^ Math.imul(c + 7, 0x85ebca6b)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** A contact as a row of two dots (fighter-size RCS); `friendly` adds the IFF row above. */
function dots(f: FrameCtx, x: number, y: number, friendly: boolean): void {
  const { g, u } = f;
  // Small bezels need more than a ~2.5 CSS-pixel dot diameter. Enlarge the entire
  // mark toward its 320px-display size so the dots and IFF rows stay separated.
  // Cap the boost for tiny displays; larger displays keep their proportional size.
  // These are CSS pixels: Surface already handles the device-pixel ratio.
  const markU = Math.max(u, Math.min(3.2, u * 1.5));
  const r = 0.55 * markU, d = 0.85 * markU;
  g.circle(x - d, y, r, true);
  g.circle(x + d, y, r, true);
  if (friendly) { g.circle(x - d, y - 1.5 * markU, r, true); g.circle(x + d, y - 1.5 * markU, r, true); }
}

function drawRuTrack(f: FrameCtx, t: PicTrack, x: number, y: number, mig: boolean): void {
  const { g, th, u, pic } = f;
  const fired = t.missiles.length > 0;
  if (t.locked) {
    // STT: circle (Su-27) / diamond (MiG-29) with the aspect line; flashes at 2 Hz after launch.
    const lost = pic.stt?.targetId === t.targetId && pic.stt.lost;
    const on = !(fired || lost) || blinkOn(2, f.now);
    g.ink(th.symHi, on ? 1.3 : 0.3, 0.36, on ? 1 : 0.25);
    if (mig) diamond(g, x, y, 2.6 * u); else g.circle(x, y, 2.4 * u);
    if (t.firm) stick(g, x, y, t.relHeading, stickLen(f, t.speed, 1.3), mig ? 2.6 * u : 2.4 * u);
    dots(f, x, y, t.friendly);
    return;
  }
  const des = t.designation;
  g.ink(des ? th.symHi : th.sym, des ? 1.2 : 0.9, 0.28, t.firm ? 1 : 0.7);
  dots(f, x, y, t.friendly);
  if (t.firm) stick(g, x, y, t.relHeading, stickLen(f, t.speed, 0.8), 1.4 * u);
  if (mig && des === 'primary' && pic.tracks.filter(tr => tr.designation).length >= 2) diamond(g, x, y, 2.4 * u);
  else if (mig && des === 'secondary') cross(g, x, y, 2.4 * u);
}
