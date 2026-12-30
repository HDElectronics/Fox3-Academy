import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Color, Group, LOD, Mesh, PerspectiveCamera, MeshBasicMaterial, MeshStandardMaterial, Texture, Vector3 } from 'three';

const mock = vi.hoisted(() => ({ load: vi.fn(), url: vi.fn(), skin: vi.fn() }));
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class { loadAsync = mock.load; },
}));
vi.mock('./assetRegistry', () => ({ assetUrl: mock.url, skinUrls: mock.skin }));
import { AssetVisual, TINT_FAR, TINT_NEAR, tintForSize } from './assets';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fixture() {
  const scene = new Group();
  const geometry = new BoxGeometry(4, 2, 8);
  const texture = new Texture();
  const paint = new MeshStandardMaterial({ color: new Color(0.4, 0.5, 0.6), map: texture });
  paint.name = 'airframe paint';
  const canopy = new MeshStandardMaterial({ color: new Color(0.02, 0.08, 0.1) });
  canopy.name = 'canopy glass';
  const dark = new MeshStandardMaterial({ color: new Color(0.01, 0.01, 0.01) });
  dark.name = 'nozzle titanium';
  const nav = new MeshStandardMaterial({ color: new Color(0.8, 0.01, 0.01) });
  nav.name = 'port navigation lens';
  const mark = new MeshStandardMaterial({ color: new Color(0.35, 0.4, 0.45) });
  mark.name = 'side marking';
  const body = new Mesh(geometry, [paint, canopy, dark, nav, mark]);
  body.name = 'body';
  scene.add(body);
  const pivot = new Group();
  pivot.name = 'wing_swing_port';
  pivot.add(new Mesh(geometry, paint));
  scene.add(pivot);
  return { scene, geometry, texture, paint, canopy, dark, nav };
}
const visuals: AssetVisual[] = [];
function visual(options?: ConstructorParameters<typeof AssetVisual>[1]): AssetVisual {
  const v = new AssetVisual('fa18c', options);
  visuals.push(v);
  return v;
}
async function flush(): Promise<void> { for (let i = 0; i < 8; i++) await Promise.resolve(); }
function body(v: AssetVisual): Mesh { return v.content!.getObjectByName('body') as Mesh; }

beforeEach(() => {
  mock.load.mockReset();
  mock.url.mockReset().mockReturnValue('/model.glb');
  mock.skin.mockReset();
  vi.stubGlobal('window', {});
});
afterEach(() => {
  for (const v of visuals.splice(0)) v.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AssetVisual ownership and optional loading', () => {
  it('deduplicates pending loads, clones pivots and materials, and keeps shared resources alive until the last user leaves', async () => {
    const model = fixture();
    const pending = deferred<{ scene: Group }>();
    mock.load.mockReturnValueOnce(pending.promise);
    const disposeGeometry = vi.spyOn(model.geometry, 'dispose');
    const disposeMaterial = vi.spyOn(model.paint, 'dispose');
    const disposeTexture = vi.spyOn(model.texture, 'dispose');
    const onReady = vi.fn();
    const a = visual({ onReady }), b = visual();
    await flush();
    expect(mock.load).toHaveBeenCalledExactlyOnceWith('/model.glb');
    expect(a.ready).toBe(false);
    pending.resolve({ scene: model.scene });
    await flush();
    expect(onReady).toHaveBeenCalledExactlyOnceWith(a);
    expect(a.ready).toBe(true);
    expect(body(a).geometry).toBe(body(b).geometry);
    expect(body(a).material).not.toBe(body(b).material);
    const firstPaint = (body(a).material as MeshStandardMaterial[])[0];
    const disposeOwn = vi.spyOn(firstPaint, 'dispose');
    a.content!.getObjectByName('wing_swing_port')!.rotation.y = 0.8;
    expect(b.content!.getObjectByName('wing_swing_port')!.rotation.y).toBe(0);
    a.dispose();
    expect(a.content).toBeNull();
    expect(a.children).toHaveLength(0);
    expect(disposeOwn).toHaveBeenCalledTimes(1);
    expect(disposeGeometry).not.toHaveBeenCalled();
    expect(disposeMaterial).not.toHaveBeenCalled();
    expect(disposeTexture).not.toHaveBeenCalled();
    const disposeObject = vi.fn();
    b.addEventListener('dispose', disposeObject);
    b.dispose();
    b.dispose();
    expect(disposeObject).toHaveBeenCalledTimes(1);
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
    expect(disposeMaterial).toHaveBeenCalledTimes(1);
    expect(disposeTexture).toHaveBeenCalledTimes(1);
  });

  it('lets clear parts throw no shadow, and every solid part throw one', async () => {
    const model = fixture(), glass = new MeshStandardMaterial({ transparent: true, opacity: 0.2 });
    const disc = new Mesh(model.geometry, glass);
    disc.name = 'propeller disc';
    model.scene.add(disc);
    mock.load.mockResolvedValueOnce({ scene: model.scene });
    const v = visual();
    await flush();
    expect(v.content!.getObjectByName('propeller disc')!.castShadow).toBe(false);
    expect(body(v).castShadow).toBe(true);
  });

  it('disposes a late result after every consumer unmounts, without attaching or calling observers', async () => {
    const model = fixture();
    const pending = deferred<{ scene: Group }>();
    mock.load.mockReturnValueOnce(pending.promise);
    const disposed = vi.spyOn(model.geometry, 'dispose');
    const onReady = vi.fn();
    const a = visual({ onReady });
    a.dispose();
    pending.resolve({ scene: model.scene });
    await flush();
    expect(a.ready).toBe(false);
    expect(a.children).toHaveLength(0);
    expect(onReady).not.toHaveBeenCalled();
    expect(disposed).toHaveBeenCalledTimes(1);
    mock.load.mockResolvedValueOnce({ scene: fixture().scene });
    const b = visual();
    await flush();
    expect(mock.load).toHaveBeenCalledTimes(2);
    expect(b.ready).toBe(true);
  });

  it('retains a pending load if another consumer mounts before it finishes', async () => {
    const model = fixture();
    const pending = deferred<{ scene: Group }>();
    mock.load.mockReturnValueOnce(pending.promise);
    const a = visual();
    a.dispose();
    const b = visual();
    pending.resolve({ scene: model.scene });
    await flush();
    expect(a.ready).toBe(false);
    expect(b.ready).toBe(true);
    expect(mock.load).toHaveBeenCalledTimes(1);
  });

  it('leaves the fallback available on failure and permits a later independent retry', async () => {
    mock.load.mockRejectedValueOnce(new Error('network failed'));
    const failedReady = vi.fn();
    const a = visual({ onReady: failedReady });
    await flush();
    expect(a.ready).toBe(false);
    expect(a.content).toBeNull();
    expect(failedReady).not.toHaveBeenCalled();
    mock.load.mockResolvedValueOnce({ scene: fixture().scene });
    const b = visual();
    await flush();
    a.dispose();
    expect(b.ready).toBe(true);
    expect(mock.load).toHaveBeenCalledTimes(2);
  });

  it('does not fetch absent assets or run browser loads in node-side simulations', async () => {
    vi.stubGlobal('window', undefined);
    const a = visual();
    vi.stubGlobal('window', {});
    mock.url.mockReturnValueOnce(undefined);
    const b = visual();
    await flush();
    expect(a.ready).toBe(false);
    expect(b.ready).toBe(false);
    expect(mock.load).not.toHaveBeenCalled();
  });

  it('reports a failed or missing file once through onFail, never after disposal and never in node', async () => {
    mock.load.mockRejectedValueOnce(new Error('network failed'));
    const onFail = vi.fn(), onReady = vi.fn();
    const a = visual({ onFail, onReady });
    await flush();
    expect(onFail).toHaveBeenCalledExactlyOnceWith(a);
    expect(onReady).not.toHaveBeenCalled();

    mock.url.mockReturnValueOnce(undefined);
    const missing = vi.fn();
    const b = visual({ onFail: missing });
    expect(missing).not.toHaveBeenCalled(); // asynchronous, like onReady
    await flush();
    expect(missing).toHaveBeenCalledExactlyOnceWith(b);

    const pending = deferred<{ scene: Group }>();
    mock.load.mockReturnValueOnce(pending.promise);
    const late = vi.fn();
    const c = visual({ onFail: late });
    c.dispose();
    pending.reject(new Error('network failed'));
    await flush();
    expect(late).not.toHaveBeenCalled();

    vi.stubGlobal('window', undefined);
    const offline = vi.fn();
    visual({ onFail: offline });
    await flush();
    expect(offline).not.toHaveBeenCalled();
  });
});

describe('AssetVisual materials and transforms', () => {
  it('applies an early tint without changing contrast details, another instance, or the template', async () => {
    const model = fixture();
    mock.load.mockResolvedValueOnce({ scene: model.scene });
    const a = visual(), b = visual();
    const tint = new Color(0.8, 0.1, 0.1);
    a.setTint(tint);
    const expected = model.paint.color.clone().lerp(tint, TINT_FAR);
    tint.setRGB(0, 1, 0);
    await flush();
    const mats = body(a).material as MeshStandardMaterial[];
    expect(mats[0].color).toEqual(expected);
    expect(mats[1].color).toEqual(model.canopy.color);
    expect(mats[2].color).toEqual(model.dark.color);
    expect(mats[3].color).toEqual(model.nav.color);
    expect((body(b).material as MeshStandardMaterial[])[0].color).toEqual(model.paint.color);
    a.setTint(null);
    expect(mats[0].color).toEqual(model.paint.color);
  });

  it('shows its own paint when large on screen and the side colour when small, with the fin mark always in the side colour', async () => {
    const near = (a: Color, b: Color) => a.toArray().forEach((v, i) => expect(v).toBeCloseTo(b.toArray()[i]!, 6));
    expect(tintForSize(20)).toBe(TINT_FAR);
    expect(tintForSize(55)).toBe(TINT_FAR);
    expect(tintForSize(300)).toBeCloseTo(TINT_NEAR, 6);
    for (let px = 40; px < 200; px += 5) expect(tintForSize(px + 5)).toBeLessThanOrEqual(tintForSize(px));
    const model = fixture();
    mock.load.mockResolvedValueOnce({ scene: model.scene });
    const a = visual(), tint = new Color(0.1, 0.4, 0.9);
    a.setTint(tint);
    a.setTintMix(tintForSize(300)); // before loading
    await flush();
    const mats = body(a).material as MeshStandardMaterial[];
    near(mats[0]!.color, model.paint.color.clone().lerp(tint, TINT_NEAR));
    const mark = new Color(0.35, 0.4, 0.45).lerp(tint, TINT_FAR);
    near(mats[4]!.color, mark);
    a.setTintMix(tintForSize(30));
    near(mats[0]!.color, model.paint.color.clone().lerp(tint, TINT_FAR));
    a.setTintMix(Number.NaN);
    near(mats[0]!.color, model.paint.color.clone().lerp(tint, TINT_FAR));
    a.setTint(null);
    near(mats[4]!.color, new Color(0.35, 0.4, 0.45));
  });

  it('borrows an early ghost override, restores current tint and never disposes the borrowed material', async () => {
    mock.load.mockResolvedValueOnce({ scene: fixture().scene });
    const ghost = new MeshBasicMaterial();
    const disposeGhost = vi.spyOn(ghost, 'dispose');
    const a = visual();
    a.setMaterial(ghost);
    await flush();
    expect(body(a).material).toBe(ghost);
    a.setTint(new Color(1, 0, 0));
    expect(body(a).material).toBe(ghost);
    a.setMaterial(null);
    const normal = body(a).material as MeshStandardMaterial[];
    expect(normal[0].color.r).toBeGreaterThan(normal[0].color.b);
    a.setMaterial(ghost);
    a.dispose();
    expect(disposeGhost).not.toHaveBeenCalled();
    ghost.dispose();
  });

  it('reports immutable intrinsic bounds independent of wrapper and parent transforms', async () => {
    mock.load.mockResolvedValueOnce({ scene: fixture().scene });
    const a = visual();
    const parent = new Group();
    parent.scale.setScalar(100);
    parent.position.set(50, 100, 500);
    parent.add(a);
    a.scale.setScalar(0.001);
    a.rotation.y = 0.8;
    expect(a.bounds).toBeNull();
    await flush();
    expect(a.bounds!.getSize(new Vector3())).toEqual(new Vector3(4, 2, 8));
    a.bounds!.min.setScalar(-1000);
    expect(a.bounds!.getSize(new Vector3())).toEqual(new Vector3(4, 2, 8));
    a.dispose();
    expect(a.bounds).toBeNull();
  });
});


describe('painted instances', () => {
  it('starts pictures alongside geometry and closes both bitmaps when the model fails', async () => {
    mock.skin.mockReturnValue({ color: 'paint', orm: 'surface' });
    const geometry = deferred<never>(), close = vi.fn(), failed = deferred<void>();
    mock.load.mockReturnValueOnce(geometry.promise);
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => ({}) }));
    const bitmap = vi.fn(async () => ({ close }));
    vi.stubGlobal('createImageBitmap', bitmap);
    visual({ onFail: () => failed.resolve() });
    await flush();
    expect(bitmap).toHaveBeenCalledTimes(2);
    geometry.reject(new Error('Missing model'));
    await failed.promise;
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('reselects detail for pod zoom and keeps early burn, glow and overrides local', async () => {
    mock.skin.mockReturnValue({ color: 'paint', orm: 'surface' });
    const scene = new Group(), geo = new BoxGeometry(1, 1, 4);
    scene.userData = { painted: 1, heightM: [-.004, .002], textureM: 5 };
    for (const name of ['skin', 'nozzle inside', 'far']) {
      const mesh = new Mesh(geo, new MeshStandardMaterial({ name }));
      mesh.name = name;
      scene.add(mesh);
    }
    const close = vi.fn();
    vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => ({}) }));
    vi.stubGlobal('createImageBitmap', async () => ({ close }));
    mock.load.mockResolvedValueOnce({ scene });
    const ready = deferred<void>();
    const a = visual(), b = visual({ onReady: () => ready.resolve(), onFail: ready.reject.bind(null, new Error('load')) });
    const flat = new MeshBasicMaterial();
    a.setWreck(flat);
    a.setExhaustGlow(1);
    await ready.promise;
    const hot = (v: AssetVisual) => (v.content!.getObjectByName('nozzle inside') as Mesh<never, MeshStandardMaterial>).material;
    expect(hot(a).userData.burn.value).toBe(1);
    expect(hot(b).userData.burn.value).toBe(0);
    expect(hot(a).emissiveIntensity).toBeGreaterThan(1);
    expect(hot(b).emissiveIntensity).toBe(0);
    a.setMaterial(flat);
    expect(hot(a)).toBe(flat);
    a.setMaterial(null);
    a.setWreck(null);
    expect(hot(a).userData.burn.value).toBe(0);
    const camera = new PerspectiveCamera(60, 1, .01, 1000);
    camera.position.z = 100;
    camera.updateMatrixWorld();
    const lod = a.content!.getObjectByProperty('isLOD', true) as LOD;
    lod.update(camera);
    expect(lod.getObjectByName('far')!.visible).toBe(true);
    camera.zoom = 30;
    camera.updateProjectionMatrix();
    lod.update(camera);
    expect(lod.getObjectByName('far')!.visible).toBe(false);
    a.dispose();
    expect(close).not.toHaveBeenCalled();
    b.dispose();
    expect(close).toHaveBeenCalledTimes(2);
    flat.dispose();
  });
});
