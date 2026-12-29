import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Reversible delivery filter for kit/paint.py's GLBs. Keep the header, JSON and view sizes:
 * each 16-byte vertex or 6-byte triangle becomes columns of small differences, low bytes
 * separate from high. gzip can now see repeated sections, chart steps and index runs. */
export function packModel(glb: Buffer): Buffer {
  const end = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8', 20, end));
  const packed = Buffer.from(glb);
  for (const view of doc.bufferViews) {
    const vertex = view.target === 34962, stride = vertex ? 16 : 6;
    const start = end + 8 + view.byteOffset, count = view.byteLength / stride;
    if (!Number.isInteger(count) || (vertex ? view.byteStride !== 16 : view.target !== 34963)) {
      throw new Error('Unexpected painted mesh layout');
    }
    for (let col = 0; col < stride;) {
      const byte = vertex && col >= 8 && col < 12;
      let previous = 0;
      for (let i = 0, off = start; i < count; i++, off += stride) {
        const value = byte ? glb[off + col] : glb.readUInt16LE(off + col);
        const delta = value - (!vertex && col ? glb.readUInt16LE(off) : previous);
        packed[start + col * count + i] = delta;
        if (!byte) packed[start + (col + 1) * count + i] = delta >> 8;
        previous = value;
      }
      col += byte ? 1 : 2;
    }
  }
  return gzipSync(packed, { level: 9 });
}

function modelDelivery(web: boolean): Plugin {
  return {
    name: 'painted-models', apply: 'build', enforce: 'pre',
    async load(id) {
      if (!id.endsWith('.glb?url')) return;
      const path = id.split('?')[0], source = packModel(await readFile(path));
      if (!web) return `export default "data:application/x-fox3;base64,${source.toString('base64')}"`;
      // Opaque, already compressed bytes. No Content-Encoding or server configuration required.
      const ref = this.emitFile({ type: 'asset', name: basename(path, '.glb') + '.mesh', source });
      return `export default import.meta.ROLLDOWN_FILE_URL_${ref}`;
    },
  };
}

// Two production builds share this config:
// - default (`npm run build`): the whole app, three.js included, inlines into one dist/index.html that opens
//   offline or from any static host. Dynamic page imports are inlined too.
// - web (`npm run build:web`, mode "web"): code split for normal static hosts. The shell loads first, each
//   route in src/app/routes.ts is its own chunk, and three.js is a shared vendor chunk, all in dist-web/.
// `npm run dev` serves the app normally in either case.
export default defineConfig(({ mode }) => {
  const web = mode === 'web';
  return {
    base: './',
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [modelDelivery(web), ...web ? [] : [viteSingleFile()]],
    build: web
      ? {
          target: 'es2022',
          outDir: 'dist-web',
          // Even the short switch click is independent of the shell and only fetched on use.
          assetsInlineLimit: file => file.endsWith('.mp3') ? false : undefined,
          rolldownOptions: {
            output: { codeSplitting: { groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }] } },
          },
        }
      : { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 100_000_000 },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'tests/**/*.test.ts'] },
  };
}) as any;
