/**
 * Graphics level: 'high' (full textures, relief, soft shadows, smooth edges) or 'low' (quarter textures, small shadow, no edge
 * samples), for machines without a real graphics card. The viewer chooses Auto, High or Low; Auto starts from the name of
 * the graphics card and steps down once if the picture stays slow. Read when a page mounts: a change remounts the page.
 */
export type GraphicsLevel = 'high' | 'low';
export type GraphicsChoice = 'auto' | GraphicsLevel;
const KEY = 'fox3academy:graphics';

let choice: GraphicsChoice = 'auto', auto: GraphicsLevel = 'high';
const listeners = new Set<(level: GraphicsLevel) => void>();
try { const v = localStorage.getItem(KEY); if (v === 'high' || v === 'low') choice = v; } catch { /* private window: Auto */ }
// Dev server only: ?gfx=high|low before the '#' (screenshots without a graphics card would otherwise always be Low).
if (import.meta.env.DEV && typeof location !== 'undefined') { const v = new URLSearchParams(location.search).get('gfx'); if (v === 'high' || v === 'low') choice = v; }

export function graphicsLevel(): GraphicsLevel { return choice === 'auto' ? auto : choice; }
export function graphicsChoice(): GraphicsChoice { return choice; }
function change(next: () => void): void { const was = graphicsLevel(); next(); if (graphicsLevel() !== was) for (const fn of [...listeners]) fn(graphicsLevel()); }
export function setGraphicsChoice(c: GraphicsChoice): void {
  change(() => { choice = c; });
  try { if (c === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, c); } catch { /* not kept */ }
}
/** What Auto means on this machine (card name at start, or a picture that stayed slow). */
export function setAutoLevel(level: GraphicsLevel): void { change(() => { auto = level; }); }
/** Cards (or none) that start on Low. Names a browser hides count as good. */
export function weakCard(name: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render|mali|adreno|powervr|videocore|intel(?!.*\barc\b)|\bgma\b|geforce (?:[2-7]\d\d|gt|mx)\b|radeon (?:hd|r[2-5])\b/i.test(name);
}
/** Set Auto's level from the card, once per visit. */
export function startLevel(r: { getContext(): WebGLRenderingContext | WebGL2RenderingContext }): void {
  if (started) return;
  started = true;
  const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext && weakCard(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)))) setAutoLevel('low');
}
let started = false;

/** Says once that the picture stayed slow: under 40 frames a second for four seconds in a row, loading time not counted. */
export class SlowWatch {
  private wait = 4; private sum = 0; private n = 0; private slow = 0; private told = false;
  frame(dt: number): boolean {
    if (this.told || dt <= 0) return false;
    if (dt >= 0.1) { this.sum = this.n = 0; return false; }              // hidden tab, breakpoint
    if (this.wait > 0) { this.wait -= dt; return false; }
    this.sum += dt; this.n++;
    if (this.sum < 1) return false;
    this.slow = this.n < 40 ? this.slow + 1 : 0; this.sum = this.n = 0;
    return (this.told = this.slow >= 4);
  }
}

/** Called with the new level whenever the level in force changes. Returns the unsubscribe function. */
export function onGraphicsLevel(fn: (level: GraphicsLevel) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
