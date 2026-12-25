/**
 * [OWNER: displays] SPO-15 "Beryoza" lamp panel as FC3 shows it (docs/research/ru-fc3.md; indicator figure in the ED
 * Su-27, MiG-29 and Su-33 manuals), laid out by SPO_PANEL:
 * 8 large forward direction lamps on an arc (10 / 30 / 50 / 90° each side, angle printed on the lens) lit yellow for the
 * primary threat, each with a small green lamp inside it for secondary threats (a threat between two lamp angles lights
 * both), 2 large rear-quadrant lamps with triangles; round the aircraft the ring of yellow signal-power segments of the
 * primary threat, filling from the lower right toward the own-aircraft mark; behind the aircraft the large red lamp
 * (steady = lock, flashing = launch); on the fuselage В / Н (above / below) half-circles for the primary threat's
 * elevation (both lit = co-altitude within ~15°); and at the bottom six lamps over the type letters П З Х Н F С
 * (yellow lamp = primary type, green letter = a radar of that type is out there).
 */
import { R2D } from '../../../sim/math';
import type { RwrContact } from '../../../sim/types';
import { blinkOn } from '../surface';
import { rwrSymbolFor, spoLampPos, spoLamps, spoRingLit, spoRingPos, SPO_FWD_LAMPS, SPO_PANEL as P } from '../geometry';
import { RX, RY, type RwrFrame } from './common';

/** The hardware row of type lamps (panel legend, not a threat table: letters come from the RWR spec). */
const TYPE_ROW = ['П', 'З', 'Х', 'Н', 'F', 'С'];

type LampState = 'off' | 'yellow' | 'green' | 'red';

export function drawSpo15(f: RwrFrame): void {
  const { g, th, u, ranked, spec } = f;
  const ctx = g.ctx;
  const prim = ranked[0] ?? null;
  const secondary = ranked.slice(1);
  const at = (p: { x: number; y: number }) => ({ x: RX(f, p.x), y: RY(f, p.y) });
  const cx = RX(f, P.cx), cy = RY(f, P.cy);

  // ---- panel face
  ctx.fillStyle = th.screen2;
  ctx.fillRect(f.ox, f.oy, f.S, f.S);
  g.ink(th.screenLine, 0, 0.4);
  roundRect(g, RX(f, 1.5), RY(f, 1.5), 97 * u, 97 * u, 4 * u);

  // ---- direction lamps: 0..7 forward, 8 / 9 rear quadrants with triangles pointing outward
  const bigOn = new Set<number>(prim ? spoLamps(prim.bearing) : []);
  const smallOn = new Map<number, RwrContact>();
  for (const c of secondary) for (const i of spoLamps(c.bearing)) if (!smallOn.has(i)) smallOn.set(i, c);
  for (let i = 0; i < 10; i++) {
    const p = at(spoLampPos(i)), q = at(spoLampPos(i, true)), on = bigOn.has(i);
    lamp(f, p.x, p.y, P.lampSize * u, on ? 'yellow' : 'off', i < 8 ? String(Math.abs(SPO_FWD_LAMPS[i])) : '');
    if (i >= 8) {
      const s = i === 8 ? -1 : 1;
      g.ink(on ? th.symInk : th.symDim, 0, 0.4);
      g.poly([p.x + s * 2.7 * u, p.y, p.x - s * 1.5 * u, p.y - 2.4 * u, p.x - s * 1.5 * u, p.y + 2.4 * u], true, on);
    }
    lamp(f, q.x, q.y, P.smallSize * u, smallOn.has(i) ? 'green' : 'off', '');
    if (on && prim) hitAt(f, p.x, p.y, (P.lampSize + 0.4) * u, prim.emitterId, 0);
    const sc = smallOn.get(i);
    if (sc) hitAt(f, q.x, q.y, 2.6 * u, sc.emitterId, 1);
  }

  // ---- red lock / launch lamp, behind the aircraft
  const rs = prim?.state;
  const launch = rs === 'launch' || rs === 'missile';
  const redOn = !!prim && (rs === 'lock' || (launch && blinkOn(3, f.now, 0.5)));
  lamp(f, cx, cy, P.redR * u, redOn ? 'red' : 'off', '');
  if (prim && (rs === 'lock' || launch)) hitAt(f, cx, cy, P.redR * u, prim.emitterId, 2);

  // ---- signal-power ring of the primary threat, and the own-aircraft mark at its open end
  const lit = prim ? spoRingLit(prim.strength) : 0;
  P.ringAngles.forEach((deg, k) => segment(f, deg, k < lit));
  const m = at(spoRingPos(P.ownMark));
  g.ink(th.symHi, 0, 0.35, 0.8);
  g.poly([m.x - 2 * u, m.y - 1.7 * u, m.x + 2 * u, m.y - 1.7 * u, m.x, m.y + 1.9 * u], true, false);

  silhouette(f, cx, cy);

  // ---- В / Н elevation half-circles on the fuselage (primary threat)
  const el = prim ? prim.elevation * R2D : 0;
  const up = !!prim && el > -15, down = !!prim && el < 15;
  halfLamp(f, cx, RY(f, P.elev.y), P.elev.r * u, true, up, 'В');
  halfLamp(f, cx, RY(f, P.elev.y), P.elev.r * u, false, down, 'Н');

  // ---- type lamps (primary) over the type letters (every type present)
  const primLetter = prim ? rwrSymbolFor(spec, prim) : null;
  const letters = new Map<string, RwrContact>();
  for (const c of ranked) { const l = rwrSymbolFor(spec, c); if (!letters.has(l)) letters.set(l, c); }
  TYPE_ROW.forEach((letter, i) => {
    const x = RX(f, P.type.x0 + i * P.type.dx), yl = RY(f, P.type.lampY), yt = RY(f, P.type.letterY);
    const isPrim = letter === primLetter, who = letters.get(letter) ?? null;
    pill(f, x, yl, 8.6 * u, 3.4 * u, isPrim ? 'yellow' : 'off');
    g.ink(who ? th.ok : th.symDim, who ? 1.3 : 0, 0.3, who ? 1 : 0.95);
    g.font(5.2, 700, 9);
    g.text(letter, x, yt + 0.1 * u);
    if (who) hitAt(f, x, (yl + yt) / 2, 5 * u, who.emitterId, isPrim ? 0 : 1);
  });
  g.reset();
}

function hitAt(f: RwrFrame, x: number, y: number, r: number, id: string, prio: number): void {
  f.hits.push({ x, y, r: Math.max(10, r), id, kind: 'lamp', prio });
}

function lampColor(f: RwrFrame, s: LampState): string {
  return s === 'yellow' ? f.th.symHi : s === 'green' ? f.th.ok : s === 'red' ? f.th.warning : f.th.screen;
}

/** A round lamp lens; lit lamps glow and their printed legend turns dark. */
function lamp(f: RwrFrame, x: number, y: number, r: number, s: LampState, legend: string): void {
  const { g, th, u } = f;
  if (s === 'off') {
    g.ink(th.screen, 0, 0.3);
    g.circle(x, y, r, true);
    g.ink(th.screenLine, 0, Math.min(0.5, Math.max(0.25, r / u / 12)));
    g.circle(x, y, r);
  } else {
    g.ink(lampColor(f, s), 1.6, 0.3);
    g.circle(x, y, r, true);
  }
  if (legend) {
    g.ink(s === 'off' ? th.symDim : th.symInk, 0, 0.3);
    g.font((r / u) * 0.84, 700, 8);
    g.text(legend, x, y + 0.1 * u);
  }
}

/** One segment of the power ring: a short rounded bar along the ring at panel angle `deg`. */
function segment(f: RwrFrame, deg: number, on: boolean): void {
  const { g, th, u } = f;
  const c = spoRingPos(deg), a = (deg * Math.PI) / 180, tx = Math.cos(a) * 2.5 * u, ty = Math.sin(a) * 2.5 * u;
  const x = RX(f, c.x), y = RY(f, c.y);
  g.ctx.lineCap = 'round';
  // An unlit segment is a dark lens with a rim, like the other lamps.
  g.ink(on ? th.symHi : th.screenLine, on ? 1.3 : 0, 2.9);
  g.line(x - tx, y - ty, x + tx, y + ty);
  if (!on) { g.ink(th.screen, 0, 2.2); g.line(x - tx, y - ty, x + tx, y + ty); }
  g.ctx.lineCap = 'butt';
}

function halfLamp(f: RwrFrame, x: number, y: number, r: number, top: boolean, on: boolean, legend: string): void {
  const { g, th, u } = f;
  const ctx = g.ctx;
  const gap = 0.35 * u;
  const cy = top ? y - gap : y + gap;
  ctx.beginPath();
  if (top) ctx.arc(x, cy, r, Math.PI, Math.PI * 2);
  else ctx.arc(x, cy, r, 0, Math.PI);
  ctx.closePath();
  if (on) { g.ink(th.symHi, 1.2, 0.3); ctx.fill(); }
  else { g.ink(th.screen, 0, 0.3); ctx.fill(); g.ink(th.screenLine, 0, 0.3); ctx.stroke(); }
  g.ink(on ? th.symInk : th.symDim, 0, 0.3);
  g.font(4.1, 700, 8);
  g.text(legend, x, top ? cy - r * 0.42 : cy + r * 0.45);
}

function pill(f: RwrFrame, x: number, y: number, w: number, h: number, s: LampState): void {
  const { g, th } = f;
  g.ink(s === 'off' ? th.screen : lampColor(f, s), s === 'off' ? 0 : 1.6, 0.3);
  roundRect(g, x - w / 2, y - h / 2, w, h, h / 2, true);
  if (s === 'off') { g.ink(th.screenLine, 0, 0.35); roundRect(g, x - w / 2, y - h / 2, w, h, h / 2); }
}

function roundRect(g: RwrFrame['g'], x: number, y: number, w: number, h: number, r: number, fill = false): void {
  const c = g.ctx;
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
  if (fill) c.fill(); else c.stroke();
}

/** Top-view aircraft outline in the middle of the ring (painted on the panel, so placard white, no glow). */
function silhouette(f: RwrFrame, cx: number, cy: number): void {
  const { g, th, u } = f;
  // Right half, nose up, in % of the display square from the panel centre; mirrored for the left side.
  const half = [
    0, -31, 1.8, -30, 3.1, -22, 3.3, -11, 12.4, 4.2, 12.4, 6.6, 3.6, 5.2, 3.4, 9, 8, 17, 8, 19.6, 2.6, 15.6, 0, 18.6,
  ];
  const pts: number[] = [];
  for (let i = 0; i < half.length; i += 2) pts.push(cx + half[i] * u, cy + half[i + 1] * u);
  for (let i = half.length - 2; i >= 0; i -= 2) pts.push(cx - half[i] * u, cy + half[i + 1] * u);
  g.ink(th.screen2, 0, 0.3);
  g.poly(pts, true, true);
  g.ink(th.placard, 0, 0.45, 0.9);
  g.poly(pts, true, false);
}
