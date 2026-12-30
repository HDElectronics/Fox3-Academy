/** Reviewed, original exterior assets. Vite embeds these in the single-file build. */
import type { AircraftId, AgWeaponId, GroundUnitKind, MissileId, SamId } from '../data/types';

/** Exteriors only a page or a lesson scene draws: battery vehicles of the HARM lessons, tankers, the AGM-88C. */
export type SceneAssetId = 'sa6-str' | 'sa6-tel' | 'sa8' | 'sa11-sr' | 'sa11-cp' | 'sa10-sr' | 'sa10-tr'
  | 'il78m' | 'kc135' | 'kc130' | 'agm88c';

export type AssetId = AircraftId | MissileId | Exclude<AgWeaponId, 'gun25t'>
  | GroundUnitKind | SamId | `${SamId}-missile` | 'r60' | 'agm65' | 'tgp' | 'gbu38' | SceneAssetId;

const files = import.meta.glob<string>('../assets/models/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
});
const urls = new Map(Object.entries(files).map(([path, url]) => [
  path.slice(path.lastIndexOf('/') + 1, -4), url,
]));

/**
 * Painted exteriors: pictures beside the file (scripts/assets/kit/paint.py). The offline single-file build carries only the
 * small set; the web build and the dev server fetch what a scene needs.
 */
const name = (path: string) => path.slice(path.lastIndexOf('/') + 1, -5);
const small = new Map(Object.entries(import.meta.glob<string>('../assets/models/small/*.webp', { eager: true, query: '?url', import: 'default' })).map(([p, url]) => [name(p), url]));
const full: Map<string, string> = import.meta.env.MODE === 'web' || import.meta.env.DEV
  ? new Map(Object.entries(import.meta.glob<string>('../assets/models/*.webp', { eager: true, query: '?url', import: 'default' })).map(([p, url]) => [name(p), url])) : new Map();
export function skinUrls(id: AssetId, level: 'high' | 'low'): { color: string; height?: string; orm: string } | undefined {
  const f = assetFileId(id), set = level === 'high' && full.has(f + '-color') ? full : small, color = set.get(f + '-color'), orm = set.get(f + '-orm');
  return color && orm ? { color, orm, height: set.get(f + '-height') } : undefined;
}

/** An absent asset deliberately leaves its consumer's procedural fallback in place. */
/** Maverick D/H/L share one simplified exterior file. */
export function assetFileId(id: AssetId): AssetId {
  return id === 'agm65d' || id === 'agm65h' || id === 'agm65l' ? 'agm65' : id;
}
export function assetUrl(id: AssetId): string | undefined { return urls.get(assetFileId(id)); }
/** Ids of the bundled exterior files (file names without `.glb`), sorted. Every one is an AssetId. */
export function bundledAssetIds(): AssetId[] { return [...urls.keys()].sort() as AssetId[]; }

/** Inverse of packModel in vite.config.ts. Only the requested model is inflated. */
export async function unpackModel(response: Response): Promise<ArrayBuffer> {
  if (!response.ok || !response.body) throw new Error(`Exterior: ${response.status}`);
  const glb = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const length = new DataView(glb).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, length)));
  for (const view of doc.bufferViews) {
    const vertex = view.target === 34962, stride = vertex ? 16 : 6;
    const bytes = new Uint8Array(glb, 28 + length + view.byteOffset, view.byteLength);
    const columns = bytes.slice(), count = bytes.length / stride;
    const words = new Uint16Array(glb, bytes.byteOffset, bytes.length / 2);
    for (let col = 0; col < stride;) {
      const byte = vertex && col >= 8 && col < 12;
      let previous = 0;
      for (let i = 0, src = col * count, dest = col; i < count; i++, src++, dest += stride) {
        if (byte) bytes[dest] = previous += columns[src];
        else {
          const base = !vertex && col ? words[3 * i] : previous;
          words[dest >> 1] = previous = base + (columns[src] | columns[src + count] << 8);
        }
      }
      col += byte ? 1 : 2;
    }
  }
  return glb;
}
