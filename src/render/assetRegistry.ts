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

/** An absent asset deliberately leaves its consumer's procedural fallback in place. */
/** Maverick D/H/L share one simplified exterior file. */
export function assetFileId(id: AssetId): AssetId {
  return id === 'agm65d' || id === 'agm65h' || id === 'agm65l' ? 'agm65' : id;
}
export function assetUrl(id: AssetId): string | undefined { return urls.get(assetFileId(id)); }
/** Ids of the bundled exterior files (file names without `.glb`), sorted. Every one is an AssetId. */
export function bundledAssetIds(): AssetId[] { return [...urls.keys()].sort() as AssetId[]; }
