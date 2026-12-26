/**
 * Two things a browser never reports: a custom property that is used but defined nowhere (the declaration is dropped,
 * so a focus ring silently disappears), and a fold-out painted in the panel colour that keeps the ground's pale ink.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const files = (dir: string, ext: RegExp): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? files(join(dir, e.name), ext) : ext.test(e.name) ? [join(dir, e.name)] : []);
const text = (ext: RegExp) => files(SRC, ext).map(f => ({ f: f.slice(SRC.length), s: readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));

describe('design tokens', () => {
  it('every custom property used without a fallback is defined somewhere', () => {
    const css = text(/\.css$/), code = text(/\.ts$/);
    const defined = new Set([
      ...css.flatMap(({ s }) => [...s.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1])),
      ...code.flatMap(({ s }) => [...s.matchAll(/['"`](--[\w-]+)['"`]/g)].map(m => m[1])),
    ]);
    const missing = css.flatMap(({ f, s }) => [...s.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].filter(m => !defined.has(m[1])).map(m => `${f}: ${m[1]}`));
    expect(missing).toEqual([]);
  });

  it('fold-outs take the panel ink in both cockpits', () => {
    const css = text(/^components\.css$/)[0].s;
    const lists = [...css.matchAll(/([^{}]+)\{[^{}]*--s-label:[^{}]*--s-title:[^{}]*\}/g)].map(m => m[1]).filter(sel => sel.includes('.ui-surface'));
    expect(lists.length).toBe(2);
    for (const sel of lists) expect(sel).toContain('.ui-disclosure');
  });
});
