/**
 * Optional asynchronous exterior visuals. Geometry and textures are shared while in use;
 * each instance owns its recolorable materials. Consumers own their procedural fallback.
 */
import { Box3, Color, Group, LOD, Material, Mesh, Texture, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl, skinUrls, unpackModel, type AssetId } from './assetRegistry';
import { graphicsLevel } from './graphics';
import { glassMaterial, loadSkinMaps, paintedMaterial, type PaintedMaterial, type SkinInfo, type SkinMaps } from './skin';
export type { AssetId } from './assetRegistry';

interface Entry {
  key: string;
  users: number;
  scene: Group | null;
  bounds: Box3 | null;
  /** Pictures of a painted exterior; null for a file whose paint is in its vertices. */
  skin: SkinMaps | null;
  settled: boolean;
  load: Promise<Group | null>;
}
const cache = new Map<string, Entry>();
const loader = new GLTFLoader();

function materials(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** Dispose a template once, including resources referenced by more than one mesh. */
function disposeTemplate(scene: Group): void {
  const geometries = new Set<BufferGeometry>();
  const mats = new Set<Material>();
  const textures = new Set<Texture>();
  scene.traverse(node => {
    if (!(node instanceof Mesh)) return;
    geometries.add(node.geometry);
    for (const material of materials(node)) mats.add(material);
  });
  for (const material of mats) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value);
    }
  }
  for (const geometry of geometries) geometry.dispose();
  for (const material of mats) material.dispose();
  for (const texture of textures) texture.dispose();
}

function release(entry: Entry): void {
  entry.users--;
  if (entry.users !== 0 || !entry.settled) return;
  if (cache.get(entry.key) === entry) cache.delete(entry.key);
  if (entry.scene) disposeTemplate(entry.scene);
  entry.skin?.dispose();
  entry.scene = null; entry.skin = null;
}

function acquire(id: AssetId, url: string): Entry {
  const level = graphicsLevel(), key = `${id}:${level}`;
  let entry = cache.get(key);
  if (entry) { entry.users++; return entry; }
  entry = { key, users: 1, scene: null, bounds: null, skin: null, settled: false, load: Promise.resolve(null) };
  cache.set(key, entry);
  const current = entry;
  // The deferred call also turns synchronous loader errors into a failed optional visual.
  const geometry = Promise.resolve().then(() => import.meta.env.PROD
    ? fetch(url).then(unpackModel).then(data => loader.parseAsync(data, ''))
    : loader.loadAsync(url));
  // Texture decoding needn't wait for the mesh. Only material creation needs its relief scale.
  const urls = skinUrls(id, level);
  const paint = urls ? loadSkinMaps(urls, { heightM: [0, 0], textureM: 0 }, level) : null;
  current.load = Promise.allSettled([geometry, paint]).then(([model, maps]) => {
    const skin = maps.status === 'fulfilled' ? maps.value : null;
    if (model.status === 'rejected') {
      skin?.dispose();
      throw model.reason;
    }
    const gltf = model.value, info = gltf.scene.userData as { painted?: number } & SkinInfo;
    if (info.painted) {
      if (!skin) {
        disposeTemplate(gltf.scene);
        throw new Error('Missing paint');
      }
      skin.info = info;
      current.skin = skin;
    } else skin?.dispose();
    current.settled = true;
    if (current.users === 0) {
      if (cache.get(key) === current) cache.delete(key);
      disposeTemplate(gltf.scene);
      current.skin?.dispose(); current.skin = null;
      return null;
    }
    current.scene = gltf.scene;
    const far = gltf.scene.getObjectByName('far');
    far?.removeFromParent();
    current.bounds = new Box3().setFromObject(gltf.scene);
    if (far) { far.visible = false; gltf.scene.add(far); }
    return gltf.scene;
  }).catch(() => {
    current.settled = true;
    // A new instance can retry; existing consumers keep their fallback without throwing.
    if (cache.get(key) === current) cache.delete(key);
    return null;
  });
  return current;
}

type ColoredMaterial = Material & { color: Color; emissive?: Color };
function colored(material: Material): material is ColoredMaterial {
  return 'color' in material && material.color instanceof Color;
}

/** Keep windows, recesses, navigation lights and surface detailing legible after tinting. */
function tintable(material: ColoredMaterial): boolean {
  if (/canopy|glass|recess|nozzle|exhaust|lens|navigation|seam|stencil|rubber|dark|joint|band/i.test(material.name)) return false;
  if (Math.max(material.color.r, material.color.g, material.color.b) < 0.08) return false;
  if (material.emissive && Math.max(material.emissive.r, material.emissive.g, material.emissive.b) > 0.001) return false;
  return true;
}

/** Share of the tactical colour in the paint: full for a small far model, a trace once it is large enough to show its own. */
export const TINT_FAR = 0.65, TINT_NEAR = 0.08;
/** Tint share for a model `px` pixels long on screen: full up to 55 px, easing to a trace at 120 px. */
export function tintForSize(px: number): number {
  const t = Math.min(1, Math.max(0, (px - 55) / 65));
  return TINT_FAR + (TINT_NEAR - TINT_FAR) * t * t * (3 - 2 * t);
}
/** Painted panels (fin tips) that keep the full side colour at any size. */
const SIDE_MARK = /side marking/i;

export interface AssetVisualOptions {
  /** Called only after attachment, and never after disposal. */
  onReady?: (visual: AssetVisual) => void;
  /**
   * Called once, asynchronously, when the browser has no bundled file for the id or the file fails to load, so a
   * consumer that must say so (the 3D models page) can. Never after disposal; never in Node (tests stay offline).
   */
  onFail?: (visual: AssetVisual) => void;
}

/** Every live exterior, for the sun shadow (sunShadow.ts). */
export const exteriors = new Set<AssetVisual>();

export class AssetVisual extends Group {
  private entry: Entry | null = null;
  private disposed = false;
  private loaded: Group | null = null;
  private tint: Color | null = null;
  private tintMix = TINT_FAR;
  private overrideMaterial: Material | null = null;
  private ownMaterials = new Map<Material, Material>();
  private bindings: { mesh: Mesh; material: Material | Material[] }[] = [];
  /** Painted exteriors only: this instance's skin and exhaust materials, the one-piece far copy and what it replaces. */
  private painted: { skin: PaintedMaterial; inside: PaintedMaterial; glass: Material; far: Mesh | null; near: Group } | null = null;
  private readonly burn = { value: 0 };
  private glow = 0;
  private forceFar: boolean | null = null;
  private wreckMaterial: Material | null = null;

  constructor(readonly assetId: AssetId, options: AssetVisualOptions = {}) {
    super();
    this.name = 'asset:' + assetId;
    const url = assetUrl(assetId);
    // Node-side render/model tests must remain offline. Browsers load only bundled URLs.
    if (typeof window === 'undefined') return;
    const fail = () => {
      if (this.disposed) return;
      try { options.onFail?.(this); } catch (error) { console.warn('Asset visual fail callback failed', error); }
    };
    if (!url) { if (options.onFail) void Promise.resolve().then(fail); return; }
    this.entry = acquire(assetId, url);
    void this.entry.load.then(template => {
      if (this.disposed) return;
      // A null template while this instance is still alive means the load failed.
      if (!template) { fail(); return; }
      const scene = template.clone(true);
      if (this.entry?.skin) this.paint(scene, this.entry.skin);
      else scene.traverse(node => {
        if (!(node instanceof Mesh)) return;
        const cloneMaterial = (original: Material): Material => {
          let copy = this.ownMaterials.get(original);
          if (!copy) { copy = original.clone(); this.ownMaterials.set(original, copy); }
          return copy;
        };
        node.material = Array.isArray(node.material)
          ? node.material.map(cloneMaterial) : cloneMaterial(node.material);
        this.bindings.push({ mesh: node, material: node.material });
        // Clear parts let the light through: canopy glass, and a turning propeller that is a faint disc.
        node.castShadow = !(Array.isArray(node.material) ? node.material : [node.material]).every(m => m.transparent);
        node.receiveShadow = true;
      });
      this.loaded = scene;
      exteriors.add(this);
      this.applyTint();
      this.applyMaterial();
      this.add(scene);
      // Callback failures must not become unhandled loader rejections.
      try { options.onReady?.(this); } catch (error) { console.warn('Asset visual ready callback failed', error); }
    });
  }

  private paint(scene: Group, maps: SkinMaps): void {
    const skin = paintedMaterial(maps, this.burn), inside = paintedMaterial(maps, this.burn, true);
    const glass = glassMaterial(this.burn);
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      const role = (node.material as Material).name;
      node.material = role === 'canopy glass' ? glass : role === 'nozzle inside' ? inside : skin;
      node.castShadow = node.receiveShadow = node.material !== glass;
      this.bindings.push({ mesh: node, material: node.material });
    });
    const far = (scene.getObjectByName('far') as Mesh | undefined) ?? null;
    const near = new Group();
    near.name = 'near';
    near.add(...scene.children.filter(c => c !== far));
    this.painted = { skin, inside, glass, far, near };
    this.setExhaustGlow(this.glow);
    if (!far) { scene.add(near); return; }
    // Three calls LOD.update for each camera before collecting its meshes. A zoomed pod and
    // a wide overview may see the same vehicle at radically different sizes in one frame.
    const lod = new LOD(), at = new Vector3();
    const threshold = graphicsLevel() === 'low' ? .32 : .115;
    lod.addLevel(near, 0).addLevel(far, 1);
    lod.update = camera => {
      const distance = -at.setFromMatrixPosition(this.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
      const projected = this.worldRadius() * camera.projectionMatrix.elements[5]!;
      const depth = camera.projectionMatrix.elements[15] === 1 ? 1 : distance;
      this.showFar(this.forceFar ?? (projected < threshold * depth));
    };
    scene.add(lod);
    this.showFar(this.forceFar ?? false);
  }

  get isPainted(): boolean { return this.painted !== null; }
  /** Char this instance, including its glass and exhaust, even if still loading. */
  setBurn(k: number): boolean {
    this.burn.value = Math.min(1, Math.max(0, k));
    return this.isPainted;
  }
  /** Keep painted wrecks textured. The borrowed flat material is for older files only. */
  setWreck(material: Material | null): void {
    this.wreckMaterial = material;
    this.setBurn(material ? 1 : 0);
    this.applyMaterial();
  }
  setExhaustGlow(k: number): void {
    this.glow = Math.min(1, Math.max(0, k));
    if (this.painted) this.painted.inside.emissiveIntensity = 8 * this.glow;
  }
  /** Force one detail level (e.g. moving gear requires near); null returns to camera selection. */
  setFar(on: boolean | null): void {
    this.forceFar = on;
    if (on !== null) this.showFar(on);
  }
  private showFar(on: boolean): void {
    if (!this.painted?.far) return;
    this.painted.far.visible = on;
    this.painted.near.visible = !on;
  }

  get ready(): boolean { return this.loaded !== null; }
  get content(): Group | null { return this.loaded; }
  /** Authored metre bounds, independent of this wrapper's scale, pose or parents. */
  get bounds(): Box3 | null { return this.ready ? this.entry?.bounds?.clone() ?? null : null; }

  /** Radius (scene units) of the ball round the loaded exterior as it is drawn now; 0 while loading. */
  worldRadius(): number { const b = this.entry?.bounds; return b && this.ready ? 0.5 * b.min.distanceTo(b.max) * this.matrixWorld.getMaxScaleOnAxis() : 0; }

  /** Tactical palette tint, or null for the authored exterior colours. Painted exteriors ignore it. */
  setTint(color: Color | null): void {
    if (this.disposed) return;
    this.tint = color?.clone() ?? null;
    this.applyTint();
  }

  /** How much of the tint the paint takes (0..1, default TINT_FAR). Cheap to call every frame: small changes are skipped. */
  setTintMix(mix: number): void {
    if (this.disposed || !Number.isFinite(mix)) return;
    const next = Math.min(1, Math.max(0, mix));
    if (Math.abs(next - this.tintMix) < 0.01) return;
    this.tintMix = next;
    this.applyTint();
  }

  /** Borrow a ghost/dead material; null restores the instance's normal tinted materials. */
  setMaterial(material: Material | null): void {
    if (this.disposed) return;
    this.overrideMaterial = material;
    this.applyMaterial();
  }

  private applyTint(): void {
    if (this.isPainted) return; // wears its own paint at every distance
    for (const [original, copy] of this.ownMaterials) {
      if (!colored(original) || !colored(copy)) continue;
      copy.color.copy(original.color);
      if (this.tint && tintable(original)) copy.color.lerp(this.tint, SIDE_MARK.test(original.name) ? Math.max(TINT_FAR, this.tintMix) : this.tintMix);
    }
  }

  private applyMaterial(): void {
    const override = this.overrideMaterial ?? (this.isPainted ? null : this.wreckMaterial);
    for (const binding of this.bindings) binding.mesh.material = override ?? binding.material;
  }

  /** Idempotent. Never disposes a borrowed override or another instance's shared resources. */
  override dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    exteriors.delete(this);
    if (this.loaded) this.remove(this.loaded);
    this.loaded = null;
    this.bindings.length = 0;
    for (const material of this.ownMaterials.values()) material.dispose();
    this.ownMaterials.clear();
    if (this.painted) for (const m of [this.painted.skin, this.painted.inside, this.painted.glass]) m.dispose();
    this.painted = null;
    this.overrideMaterial = null;
    this.wreckMaterial = null;
    this.tint = null;
    if (this.entry) release(this.entry);
    this.entry = null;
    super.dispose();
  }
}
