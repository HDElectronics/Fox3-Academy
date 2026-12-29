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

export function graphicsLevel(): GraphicsLevel { return choice === 'auto' ? auto : choice; }
export function graphicsChoice(): GraphicsChoice { return choice; }
function change(next: () => void): void { const was = graphicsLevel(); next(); if (graphicsLevel() !== was) for (const fn of [...listeners]) fn(graphicsLevel()); }
export function setGraphicsChoice(c: GraphicsChoice): void {
  change(() => { choice = c; });
  try { if (c === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, c); } catch { /* not kept */ }
}
/** What Auto means on this machine (card name at start, or a picture that stayed slow). */
export function setAutoLevel(level: GraphicsLevel): void { change(() => { auto = level; }); }
/** Called with the new level whenever the level in force changes. Returns the unsubscribe function. */
export function onGraphicsLevel(fn: (level: GraphicsLevel) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
