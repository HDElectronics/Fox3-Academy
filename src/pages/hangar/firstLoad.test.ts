/** Learn is the first page everybody opens: its lesson cards must not wait for three.js or the simulation. */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../..', import.meta.url));

/** Every module a file loads up front: its static imports and re-exports, not `import type` and not `import()`. */
function staticGraph(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>(), packages = new Set<string>(), todo = [entry];
  while (todo.length) {
    const file = todo.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of code.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'"();]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) {
      const id = m[1];
      if (!id.startsWith('.')) { packages.add(id); continue; }
      const base = join(dirname(file), id);
      const hit = [base, base + '.ts', join(base, 'index.ts')].find(f => existsSync(f) && /\.ts$/.test(f));
      if (hit) todo.push(hit);
    }
  }
  return { files, packages };
}

describe('what Learn loads before its first lesson card', () => {
  it('leaves three.js, the renderer and the flying simulation out', () => {
    const { files, packages } = staticGraph(join(SRC, 'pages/hangar/index.ts'));
    expect(files.size).toBeGreaterThan(20);
    expect([...packages]).toEqual([]);
    const names = [...files].map(f => relative(SRC, f));
    expect(names.filter(f => f.startsWith('render/') || f === 'sim/world.ts')).toEqual([]);
  });
});
