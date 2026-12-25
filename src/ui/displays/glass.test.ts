/** [OWNER: displays] The see-through glass: what goes behind the symbology, in which order, and how dark a bright sky gets. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Theme } from '../theme';
import { GLASS_TINT, behindGlass, darkEdge } from './glass';

const css = readFileSync(new URL('../../styles/tokens.css', import.meta.url), 'utf8');
/** Token values per skin: the first block is the Western one, the second the Russian overrides. */
const [us, ru] = [css.slice(0, css.indexOf('data-cockpit="ru"')), css.slice(css.indexOf('data-cockpit="ru"'))];
const token = (block: string, name: string): string => block.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))![1];
const rgb = (hex: string): number[] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = (c: number[]): number => {
  const [r, g, b] = c.map(v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Records the canvas calls that matter: the composite mode, the fill and shadow colours, and what was drawn. */
function fakeCtx() {
  const log: string[] = [];
  const stack: Record<string, unknown>[] = [];
  const st: Record<string, unknown> = { globalCompositeOperation: 'source-over', fillStyle: '', shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, globalAlpha: 1 };
  const canvas = { name: 'self' };
  const ctx = new Proxy({ canvas } as Record<string, unknown>, {
    get(t, p: string) {
      if (p in t) return t[p];
      if (p === 'save') return () => { stack.push({ ...st }); };
      if (p === 'restore') return () => { Object.assign(st, stack.pop()); };
      if (p === 'drawImage') return (img: { name: string }, x: number) => { log.push(`${st.globalCompositeOperation} ${img.name}${img === canvas ? ` at ${x} shadow ${st.shadowColor} offset ${st.shadowOffsetX}` : ''}`); };
      if (p === 'fillRect') return () => { log.push(`${st.globalCompositeOperation} fill ${st.fillStyle}`); };
      return st[p];
    },
    set(_t, p: string, v) { st[p] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log, st };
}
const th = { screen: '#030706' } as Theme;

describe('HUD glass', () => {
  it('slides the edge, the tint, the world and the base in behind the symbology, in that order', () => {
    const { ctx, log, st } = fakeCtx();
    behindGlass(ctx, th, 200, 100, 2, { name: 'world' } as unknown as CanvasImageSource);
    expect(log.every(l => l.startsWith('destination-over'))).toBe(true);
    const what = log.map(l => l.split(' ')[1]);
    expect(what.filter((w, i) => w !== what[i - 1])).toEqual(['self', 'fill', 'world', 'fill']);
    expect(log.at(-1)).toBe('destination-over fill #030706');
    expect(st.globalCompositeOperation).toBe('source-over');
  });
  it('adds only the shadow of the symbology, never a second copy of it', () => {
    const { ctx, log } = fakeCtx();
    darkEdge(ctx, th, 200, 100, 2);
    // Drawn two widths to the left, with a shadow offset of two widths back in device pixels.
    for (const l of log) expect(l).toBe('destination-over self at -400 shadow #030706 offset 800');
  });
  it('needs no edge without a world: plain dark glass', () => {
    const { ctx, log } = fakeCtx();
    behindGlass(ctx, th, 200, 100, 2, null);
    expect(log).toEqual(['destination-over fill #030706']);
  });
  it.each([['Western', us], ['Russian', ru]])('keeps a line on the %s HUD above 3:1 against the brightest sky the app draws', (_n, block) => {
    const screen = rgb(token(block, 'screen')), sky = [229, 230, 226]; // measured behind the landing HUD before any tint
    const seen = sky.map((v, i) => v * (1 - GLASS_TINT) + screen[i] * GLASS_TINT);
    expect(contrast(rgb(token(block, 'sym')), seen)).toBeGreaterThan(3);
  });
});
