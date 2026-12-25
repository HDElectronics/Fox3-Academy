/**
 * [OWNER: displays] The see-through HUD glass, shared by every HUD that shows the world behind its symbology (gun sight,
 * Su-25T, A-10C, landing). Symbology is one green, and a bright sky behind it is nearly as light, so the world is darkened
 * like a tinted combiner and every line and letter gets a dark edge.
 *
 * Draw the symbology first, on a cleared canvas; then call `behindGlass`, which slides the dark edge, the tint and the
 * world in behind it. That costs a few image copies for the whole HUD instead of a filter on every stroke.
 */
import type { Theme } from '../theme';
import { alpha } from '../theme';

/** Share of the display-glass colour laid over the world picture (0 = clear, 1 = black glass). */
export const GLASS_TINT = 0.5;
/**
 * The dark edge round the symbology: blur width in CSS px, and how many times it is laid down (thin lines blur to almost
 * nothing, so once is not enough). Sensor video takes a narrower one, so a gate does not black out the small target in it.
 */
export interface Edge { px: number; passes: number }
const HUD_EDGE: Edge = { px: 2.2, passes: 4 };
export const VIDEO_EDGE: Edge = { px: 1.1, passes: 3 };

/** Lay the dark edge behind what is on the canvas. `w`, `h` in CSS px (the context is scaled by `dpr`). */
export function darkEdge(ctx: CanvasRenderingContext2D, th: Theme, w: number, h: number, dpr: number, edge: Edge = HUD_EDGE): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.globalAlpha = 1;
  ctx.shadowColor = th.screen;
  ctx.shadowBlur = edge.px * dpr;
  // Only the shadow is wanted: the copy itself lands off the canvas (shadow offsets are in device pixels).
  ctx.shadowOffsetX = 2 * w * dpr;
  for (let i = 0; i < edge.passes; i++) ctx.drawImage(ctx.canvas, -2 * w, 0, w, h);
  ctx.restore();
}

/** Put the world (or, without one, plain dark glass) behind the symbology already on the canvas. */
export function behindGlass(ctx: CanvasRenderingContext2D, th: Theme, w: number, h: number, dpr: number, world: CanvasImageSource | null): void {
  if (world) darkEdge(ctx, th, w, h, dpr);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.globalAlpha = 1;
  ctx.shadowColor = 'rgba(0,0,0,0)';
  ctx.shadowBlur = 0;
  if (world) {
    ctx.fillStyle = alpha(th.screen, GLASS_TINT);
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(world, 0, 0, w, h);
  }
  ctx.fillStyle = th.screen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
