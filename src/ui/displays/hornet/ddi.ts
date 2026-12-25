/**
 * [OWNER: displays] What every F/A-18C DDI page shares: the pushbutton numbering and the way legends are written.
 * Used by the radar page (radar/mfd.ts), the HARM pages and the JDAM / ATFLIR stores page, so one jet has one numbering.
 * Side legends are stacked vertical letters unless `horizontal`, top and bottom legends horizontal. The spacing is the
 * trainer's layout in percent of the page, not measured art.
 */
import type { Theme } from '../../theme';
import type { Align, Gfx } from '../surface';

/**
 * DDI pushbutton numbering in DCS (ED F/A-18C guide figs. 82, 203, 210, 212, 214): left column 1 (bottom) to 5 (top), top row 6-10
 * left to right, right column 11 (top) to 15 (bottom), bottom row 16 (right) to 20 (left).
 */
export type Osb = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20;

/** Every pushbutton, 1 to 20. */
export const ALL_OSB: Osb[] = Array.from({ length: 20 }, (_, i) => (i + 1) as Osb);

export type OsbSide = 'left' | 'top' | 'right' | 'bottom';
export interface OsbAnchor { x: number; y: number; side: OsbSide; align: Align }

/** Legend centres along an edge, in % of the page side, for the five buttons of that edge (trainer layout). */
const ALONG = [20, 35, 50, 65, 80];
/** Inset of the legend anchor from the page edge (% of the side). */
const INSET_SIDE = 3;
const INSET_TB = 4.5;

/**
 * Where the legend of pushbutton `n` sits on a square page of side `s` (px), using the DCS Hornet numbering.
 * Left / right anchors are at the inner edge of the legend (align left / right); top / bottom at its centre.
 */
export function hornetOsbAnchor(n: Osb, s: number): OsbAnchor {
  if (!Number.isInteger(n) || n < 1 || n > 20) throw new RangeError(`OSB ${n} does not exist`);
  const p = (pct: number) => (s * pct) / 100;
  if (n <= 5) return { x: p(INSET_SIDE), y: p(ALONG[5 - n]), side: 'left', align: 'left' };
  if (n <= 10) return { x: p(ALONG[n - 6]), y: p(INSET_TB), side: 'top', align: 'center' };
  if (n <= 15) return { x: p(100 - INSET_SIDE), y: p(ALONG[n - 11]), side: 'right', align: 'right' };
  return { x: p(ALONG[20 - n]), y: p(100 - INSET_TB), side: 'bottom', align: 'center' };
}

export interface LegendOpts {
  boxed?: boolean;
  crossed?: boolean;
  dim?: boolean;
  /** A DCS legend the trainer does not model: the normal colour at reduced strength (still readable). */
  faint?: boolean;
  /** Font size in u (1 u = 1 % of the page side). */
  size?: number;
  /** Force horizontal text on a side button. */
  horizontal?: boolean;
}
export interface Bounds { x0: number; y0: number; x1: number; y1: number }

/** Write `text` stacked as vertical letters, column centred on x, block centred on y. Returns its bounds. */
export function stackedText(g: Gfx, text: string, x: number, y: number): Bounds {
  const px = parseFloat(g.ctx.font) || 10;
  const chars = [...text];
  const lh = px * 1.02;
  const top = y - (chars.length * lh) / 2;
  let w = 0;
  chars.forEach((ch, i) => {
    if (ch !== ' ') g.text(ch, x, top + lh * (i + 0.5), 'center', 'middle');
    w = Math.max(w, g.measure(ch));
  });
  return { x0: x - w / 2, y0: top, x1: x + w / 2, y1: top + chars.length * lh };
}

/** Write horizontal text at (x, y) with the given alignment. Returns its bounds. */
export function lineText(g: Gfx, text: string, x: number, y: number, align: Align): Bounds {
  const px = parseFloat(g.ctx.font) || 10;
  const w = g.measure(text);
  const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  g.text(text, x, y, align, 'middle');
  return { x0, y0: y - px * 0.55, x1: x0 + w, y1: y + px * 0.55 };
}

/** Box and / or X over a legend's bounds. */
export function decorate(g: Gfx, b: Bounds, boxed: boolean, crossed: boolean): void {
  const p = 0.6 * g.u;
  if (boxed) g.rect(b.x0 - p, b.y0 - p * 0.5, b.x1 - b.x0 + 2 * p, b.y1 - b.y0 + p);
  if (crossed) g.segs([b.x0 - p, b.y0 - p * 0.5, b.x1 + p, b.y1 + p * 0.5, b.x0 - p, b.y1 + p * 0.5, b.x1 + p, b.y0 - p * 0.5]);
}

/** The legend of pushbutton `n`: stacked on the side columns, horizontal on the top and bottom rows. */
export function drawHornetLegend(g: Gfx, th: Theme, s: number, n: Osb, text: string, o: LegendOpts = {}): Bounds {
  const a = hornetOsbAnchor(n, s);
  g.font(o.size ?? 3.2, 700, 8);
  g.ink(o.dim ? th.symDim : th.sym, o.faint ? 0.3 : 1, 0.3, o.faint ? 0.6 : 1);
  let b: Bounds;
  if ((a.side === 'left' || a.side === 'right') && !o.horizontal) {
    const cw = g.measure('M');
    const x = a.side === 'left' ? a.x + cw / 2 : a.x - cw / 2;
    b = stackedText(g, text, x, a.y);
  } else {
    b = lineText(g, text, a.x, a.y, a.align);
  }
  decorate(g, b, !!o.boxed, !!o.crossed);
  return b;
}

/** Faint ticks at the page edge for all 20 pushbuttons. */
export function drawHornetOsbTicks(g: Gfx, th: Theme, s: number): void {
  const u = g.u, segs: number[] = [];
  for (const n of ALL_OSB) {
    const a = hornetOsbAnchor(n, s);
    if (a.side === 'top') segs.push(a.x, 0, a.x, 1.2 * u);
    else if (a.side === 'bottom') segs.push(a.x, s, a.x, s - 1.2 * u);
    else if (a.side === 'left') segs.push(0, a.y, 1.2 * u, a.y);
    else segs.push(s, a.y, s - 1.2 * u, a.y);
  }
  g.ink(th.symDim, 0, 0.3, 0.8);
  g.segs(segs);
}
