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

// The shell requests the progress model on every route. Start that download with
// the shell itself, leaving route-specific code and the 3D view lazy.
function preloadGoals(): Plugin {
  return {
    name: 'preload-goals', apply: 'build',
    transformIndexHtml(_, context) {
      const goals = Object.values(context.bundle ?? {}).find(item => item.type === 'chunk' && item.name === 'goals');
      if (goals) return [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: './' + goals.fileName }, injectTo: 'head' }];
    },
  };
}

// In a BOM-marked UTF-16 document, U+3000..U+AFFF hold 15 bits per code unit. No
// markup, newline conversion, NULs or surrogates. The byte count excludes padding.
function offlineBlock(id: string, bytes: Uint8Array): string {
  const text = Buffer.alloc(Math.ceil(bytes.length * 8 / 15) * 2);
  let bits = 0, pending = 0, at = 0;
  for (const byte of bytes) {
    pending |= byte << bits;
    bits += 8;
    if (bits >= 15) {
      text.writeUInt16LE(0x3000 + (pending & 32767), at);
      at += 2;
      pending >>>= 15;
      bits -= 15;
    }
  }
  if (bits) text.writeUInt16LE(0x3000 + pending, at);
  return `<script type="application/octet-stream" id="${id}" data-size="${bytes.length}">${text.toString('utf16le')}</script>`;
}

// Runs in the offline page only. The module-local fetch handles our block references;
// regular URLs and the browser's own fetch are unaffected. No persistent blob URLs.
const readBlock = `function readBlock(id) {
  const tag = document.getElementById(id), text = tag.textContent;
  const bytes = new Uint8Array(Number(tag.dataset.size));
  let pending = 0, bits = 0, at = 0;
  for (let i = 0; i < text.length; i++) {
    pending |= (text.charCodeAt(i) - 0x3000) << bits;
    bits += 15;
    while (bits >= 8) {
      bytes[at++] = pending;
      pending >>>= 8;
      bits -= 8;
    }
  }
  return bytes;
}`;
const localFetch = `${readBlock}
async function fetch(input, options) {
  if (typeof input !== 'string' || !input.startsWith('fox3:')) return window.fetch(input, options);
  options?.signal?.throwIfAborted();
  const [, id, type] = input.split(':');
  return new Response(readBlock(id), { headers: { 'Content-Type': type } });
}`;

function offlineFile(): Plugin {
  return {
    name: 'offline-blocks', apply: 'build', enforce: 'post',
    generateBundle(_, bundle) {
      const file = bundle['index.html'];
      if (file.type !== 'asset' || typeof file.source !== 'string') throw new Error('Expected inline HTML');
      const blocks: string[] = [], ids = new Map<string, string>();
      const asset = (_: string, type: string, base64: string) => {
        let id = ids.get(base64);
        if (!id) {
          id = `asset${ids.size}`;
          ids.set(base64, id);
          blocks.push(offlineBlock(id, Buffer.from(base64, 'base64')));
        }
        return `fox3:${id}:${type}`;
      };
      const html = file.source.replace(/<meta charset="utf-8">/, '')
        .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:,">')
        .replace(/<script type="module"[^>]*>([\s\S]*?)<\/script>/, (_, code: string) => {
          const js = code.replace(/data:(application\/x-fox3|audio\/mpeg|image\/(?:webp|png));base64,([\w+/=]+)/g, asset);
          return offlineBlock('code', gzipSync(localFetch + '\n' + js, { level: 9 }));
        })
        .replace(/<style[^>]*>([\s\S]*?)<\/style>/, (_, css: string) => offlineBlock('css', gzipSync(css, { level: 9 })));
      if (!blocks.length || !html.includes('id="css"')) throw new Error('Missing offline resources');
      const boot = `<script type="module">
${readBlock}
async function inflate(id) {
  const stream = new Response(readBlock(id)).body.pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  document.getElementById(id).remove();
  return text;
}
const [css, js] = await Promise.all([inflate('css'), inflate('code')]);
const style = document.createElement('style');
style.textContent = css;
document.head.append(style);
const app = document.createElement('script');
app.type = 'module';
app.textContent = js;
document.body.append(app);
</script>`;
      file.source = Buffer.from('\uFEFF' + html.replace('</body>', () => blocks.join('') + boot + '</body>'), 'utf16le');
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
    plugins: [modelDelivery(web), ...(web ? [preloadGoals()] : [viteSingleFile(), offlineFile()])],
    build: web
      ? {
          target: 'es2022',
          outDir: 'dist-web',
          modulePreload: { polyfill: false },
          // Even the short switch click is independent of the shell and only fetched on use.
          assetsInlineLimit: file => file.endsWith('.mp3') ? false : undefined,
          rolldownOptions: {
            output: { codeSplitting: { groups: [
              { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ },
              // The Learn bar always reads these together, before the first lesson card.
              { name: 'goals', includeDependenciesRecursively: false, test: (id: string) =>
                /\/src\/pages\/(?:progress\/model|tgp\/ids|(?:atflir|jdam|cas|strike|tgp|harm)\/lessons)\.ts$/.test(id)
                || /\/src\/(?:app\/learningProgress|data\/(?:agWeapons|sams|rwr|flightOps|ships|tankers))\.ts$/.test(id) },
            ] } },
          },
        }
      : { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 100_000_000 },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'tests/**/*.test.ts'] },
  };
}) as any;
