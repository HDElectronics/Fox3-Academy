/**
 * Optional asynchronous exterior visuals. Geometry and textures are shared while in use;
 * each instance owns its recolorable materials. Consumers own their procedural fallback.
 */
import { Box3, Color, Group, Material, Mesh, Texture } from 'three';
import type { BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl, skinUrls, type AssetId } from './assetRegistry';
import { graphicsLevel } from './graphics';
import { glassMaterials, loadSkinMaps, paintedMaterial, type PaintedMaterial, type SkinInfo, type SkinMaps } from './skin';
export type { AssetId } from './assetRegistry';

interface Entry {
  users: number;
  scene: Group | null;
  bounds: Box3 | null;
  /** Pictures of a painted exterior; null for a file whose paint is in its vertices. */
  skin: SkinMaps | null;
  settled: boolean;
  load: Promise<Group | null>;
}
const cache = new Map<AssetId, Entry>();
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

function release(id: AssetId, entry: Entry): void {
  entry.users--;
  if (entry.users !== 0 || !entry.settled) return;
  if (cache.get(id) === entry) cache.delete(id);
  if (entry.scene) disposeTemplate(entry.scene);
  entry.skin?.dispose();
  entry.scene = null; entry.skin = null;
}

function acquire(id: AssetId, url: string): Entry {
  let entry = cache.get(id);
  if (entry) { entry.users++; return entry; }
  entry = { users: 1, scene: null, bounds: null, skin: null, settled: false, load: Promise.resolve(null) };
  cache.set(id, entry);
  const current = entry;
  // The deferred call also turns synchronous loader errors into a failed optional visual.
  current.load = Promise.resolve().then(() => loader.loadAsync(url)).then(async gltf => {
    const info = gltf.scene.userData as { painted?: number } & SkinInfo, level = graphicsLevel(), urls = info.painted ? skinUrls(id, level) : undefined;
    if (urls) current.skin = await loadSkinMaps(urls, info, level);
    current.settled = true;
    if (current.users === 0) {
      if (cache.get(id) === current) cache.delete(id);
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
    if (cache.get(id) === current) cache.delete(id);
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
  private painted: { skin: PaintedMaterial; inside: PaintedMaterial; glass: Material[]; far: Mesh | null; near: Group } | null = null;
  private far = false;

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

  /** A painted exterior: skin, exhaust inside and two-layer glass from shared pictures, materials of this instance. */
  private paint(scene: Group, maps: SkinMaps): void {
    const skin = paintedMaterial(maps), inside = paintedMaterial(maps, true), glass = glassMaterials(), mirrors: [Mesh, Mesh][] = [];
    inside.userData.burn = skin.userData.burn;
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      const role = (node.material as Material).name;
      node.material = role === 'canopy glass' ? glass[0] : role === 'nozzle inside' ? inside : skin;
      node.castShadow = node.receiveShadow = role !== 'canopy glass';
      if (role === 'canopy glass') { node.renderOrder = 2; const m = new Mesh(node.geometry, glass[1]); m.name = node.name + ' mirror'; m.renderOrder = 3; mirrors.push([node, m]); this.bindings.push({ mesh: m, material: glass[1] }); }
      this.bindings.push({ mesh: node, material: node.material });
    });
    for (const [node, m] of mirrors) node.add(m);
    const far = (scene.getObjectByName('far') as Mesh | undefined) ?? null;
    const near = new Group();
    near.name = 'near';
    near.add(...scene.children.filter(c => c !== far));
    scene.add(near);
    this.painted = { skin, inside, glass, far, near };
  }

  /** True for a painted exterior: it keeps its own colours at every size. */
  get isPainted(): boolean { return this.painted !== null; }
  /** Char a painted exterior, 0 (whole) to 1 (burnt out). False when this file cannot (its owner then uses setMaterial). */
  setBurn(k: number): boolean { if (!this.painted) return false; this.painted.skin.userData.burn.value = Math.min(1, Math.max(0, k)); return true; }
  /** Glow inside the exhaust, 0 (cold) to 1 (full burner). */
  setExhaustGlow(k: number): void { if (this.painted) this.painted.inside.emissiveIntensity = .12 + 3.2 * Math.min(1, Math.max(0, k)); }
  /** Draw the light one-piece copy instead of every part: for a model small on screen whose moving parts are all stowed. */
  setFar(on: boolean): void {
    if (!this.painted?.far || on === this.far) return;
    this.far = on; this.painted.far.visible = on; this.painted.near.visible = !on;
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
    for (const binding of this.bindings) binding.mesh.material = this.overrideMaterial ?? binding.material;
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
    if (this.painted) for (const m of [this.painted.skin, this.painted.inside, ...this.painted.glass]) m.dispose();
    this.painted = null;
    this.overrideMaterial = null;
    this.tint = null;
    if (this.entry) release(this.assetId, this.entry);
    this.entry = null;
    super.dispose();
  }
}
